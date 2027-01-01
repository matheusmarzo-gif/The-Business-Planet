import { createHash, randomUUID } from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import type { Duplex } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { config as loadDotEnv } from 'dotenv';
import express, { type RequestHandler } from 'express';
import { toNodeHandler } from 'better-auth/node';
import { createRemoteJWKSet, errors as joseErrors, jwtVerify } from 'jose';
import { Pool, types, type PoolClient } from 'pg';
import { createClient } from 'redis';
import { WebSocket, WebSocketServer } from 'ws';
import {
  createGameAuth,
  getBetterAuthEnvironment,
  migrateBetterAuthSchema,
} from './auth.js';
import {
  type CityZone,
  type CityZoneBounds,
  type CityZoneType,
  type CityPlacementError,
  calculateCityEconomy,
  getCityAtPosition,
  getCityZonePlacementError,
  getCityPlacementError,
  parseCityMinimumWage,
  MAX_CITY_ZONES,
  MUNICIPAL_AREA_RADIUS,
} from '../src/types/city.js';
import {
  createRoadTileDeltaSince,
  getRoadConstructionCost,
  getRoadConnectivityError,
  getRoadConnectedBuildingIds,
  getRoadPlacementError,
  MAX_ROAD_PATH_TILES,
  type RoadPlacementError,
  type RoadPosition,
  type RoadTile,
  type RoadTileRevisionChange,
} from '../src/types/road.js';
import type {
  CityBuildingsUpdate,
  CityRoadUpdate,
  RoadViewPosition,
} from '../src/types/worldSync.js';
import {
  capRentForCityPopulation,
  getResidenceDefinition,
  getMaxRentForCityPopulation,
  getResidencePlacementError,
  isRentIncreaseWithinCityAverageStepLimit,
  isStorageBuilding,
  isWarehouseExtension,
  canStoreProduct,
  RURAL_RESIDENCE_INCOME_PRODUCT_IDS,
  getRuralResidenceProductionUnitPrice,
  getResidenceProductionDailyPerCapitaIncome,
  getTheoreticalResidenceProductionUnits,
  getProductionRuleForBuilding,
  getRequiredConstructionWorkPoints,
  getSelectedOutputProductId,
  isPlayerBuildableConstructionType,
  planConstructionMaterialWithdrawals,
  parseInputProductSelection,
  parseOutputProductSelection,
  parseRent,
  parseWorkSettings,
  getMaxWorkPointsMode,
  getResidentialBuildingName,
  supportsProductionHistory,
  RESIDENCES,
  RESIDENCE_STATS,
  MAX_RENT,
  SHOP_TYPES,
  WORKER_SEARCH_RADIUS,
  DEFAULT_MIN_WORKER_TECHNIQUE,
  isWithinWorkerSearchRadius,
  type ResidentialBuilding,
  type ResidentialBuildingSummary,
  type ResidenceCost,
  type ResidenceType,
  type WorldBuilding,
  type ResidencePlacementError,
} from '../src/types/residence.js';
import type {
  EducationLevel,
  ResidentGroup,
  ResidenceResidentDetails,
  ResidentStatus,
} from '../src/types/resident-qualification.js';
import type {
  WebSocketTrafficHour,
  WebSocketTrafficSnapshot,
} from '../src/types/websocketTraffic.js';
import type {
  DatabaseQueryTrafficEntry,
  DatabaseQueryTrafficSnapshot,
} from '../src/types/performanceLog.js';
import {
  estimateDatabaseResponseBytes,
  identifyDatabaseQuery,
  type DatabaseQueryIdentity,
} from './database-query-traffic.js';
import {
  getExpectedConstructionCost,
  getStockCapacity,
  getStockCapacitySlots,
  getStockLevel,
  getStockUpgradeCost,
  type StockCapacityKey,
  type StockCapacityUpgradeQuote,
  type StockLevels,
} from '../src/types/stockCapacity.js';
import {
  createWorldDelta,
  type WorldDelta,
  type WorldEntities,
} from '../src/types/worldSync.js';
import { RESET_BALANCE, STARTING_BALANCE } from '../src/types/wallet.js';
import { isCurrencyAmount, roundCurrency } from '../src/types/currency.js';
import { selectPreferredCity } from '../src/types/preferredCity.js';
import {
  calculateLocalDemandSummary,
  type LocalDemandResidence,
  type LocalDemandShop,
} from '../src/types/localDemand.js';
import {
  calculateDailyRentRevenue,
  calculateEstimatedShopNetRevenue,
  getAccountingStockLossByProduct,
  estimateConstructionMaterialValue,
  estimateInventoryValue,
  getConsumedInputQuantityPerProducedUnit,
  getEstimatedInventoryUnitCost,
  estimateBlendedUnitCost,
  estimateProductionUnitCostBreakdown,
  getShopProductUnitCostEstimate,
  getShopSalesAndLossByProduct,
  getAccountingWeekRange,
  parseAccountingPeriodDays,
  parseAccountingWeekOffset,
  type AccountingAnnualTaxForecast,
  type AccountingMunicipalSummary,
  type AccountingProductUnitCostBreakdown,
  type ProductUnitCostInput,
  type ProductionUnitCostBreakdown,
} from '../src/types/accounting.js';
import { rankPlayers } from '../src/types/leaderboard.js';
import {
  isPastDailyWorldRefreshTime,
  isPastDynamicPricingTime,
  isValidTimeScale,
  parseMasterGrant,
} from '../src/types/worldClock.js';
import {
  allocateCurrencyByWeight,
  calculateAnnualTaxes,
  exceedsOwnedTileLimits,
} from '../src/types/taxes.js';
import {
  canRunForMayor,
  canVoteForMayor,
  canVoteForMunicipalLaw,
  getMunicipalElectionCycle,
  getMunicipalMandateStartYear,
  isMunicipalityAccountId,
  isMunicipalLawProposalApproved,
  selectMunicipalElectionWinner,
  type MunicipalResidentDetails,
} from '../src/types/municipality.js';
import {
  applyMunicipalTerritorialLaw,
  createZeroMunicipalCategoryAmounts,
  describeMunicipalLawChanges,
  getMunicipalFoodRestrictionDailyCost,
  getMunicipalLocalFestivalActivationCost,
  getMunicipalLocalFestivalDaysRemaining,
  getMunicipalIncomeSupplement,
  getMunicipalLawProposalCost,
  getMunicipalStudyIncentiveDailyCost,
  getMunicipalStudyIncentiveHouseholdIncome,
  getMunicipalStudyPromotionRate,
  getMunicipalSubsidizedBooksDailyCost,
  getMunicipalWorkplaceCategory,
  isMunicipalLocalFestivalActiveOnDay,
  isMunicipalIncentiveEnabled,
  isMunicipalSalaryTaxEnabled,
  expireMunicipalLaws,
  expireMunicipalTerritorialLaws,
  prepareMunicipalLawPromulgation,
  MUNICIPAL_LOCAL_FESTIVAL_COOLDOWN_YEARS,
  MUNICIPAL_SUBSIDIZED_BOOKS_QA_PER_CYCLE,
  MUNICIPAL_BUSINESS_INCENTIVE_RATE,
  MUNICIPAL_SALARY_TAX_RATE,
  parseMunicipalLaws,
  type MunicipalLaws,
  type MunicipalIncomeEstimateHousehold,
  type MunicipalLawEstimateData,
} from '../src/types/municipalLaws.js';
import {
  advanceConstructionPeriod,
  allocateWorkers,
  allocateWorkersWithIndividualCandidates,
  allocateWorkersWithTemporaryCandidates,
  CONSTRUCTION_WORK_PERIOD_HOURS,
  getAverageWorkerTechnique,
  getAverageIncomes,
  getDailyWorkPoints,
  getEmploymentSummary,
  getSecondStageEmploymentWellbeingPenalty,
  getFixedResidentWorkplaceIds,
  getInitialDesiredWorkers,
  getConstructionPayrollInstallment,
  getImmediateConstructionHireCount,
  isEligibleForTemporaryWorkers,
  getTemporaryWorkerAverages,
  getTemporaryWorkerPoolSize,
  getMaxDesiredWorkers,
  getWeightedAverageOfferedWage,
  getTechniqueAdjustedWage,
  getWorkPointWorkerCount,
  getWorkersForWorkPoints,
  getWarehouseMaximumWorkPointsTarget,
  getPayroll,
  type EmploymentSummaryWorkplace,
  type EmploymentResidence,
  type EmploymentWorkplace,
  type JobAssignment,
  type TemporaryWorkerProfile,
} from '../src/types/employment.js';
import {
  calculateShopCompetition,
  calculateShopCompetitionRows,
  estimateShopAvailabilityPrice,
  estimateShopDynamicPrice,
  getBasketBreakdown,
  getBasketCost,
  getDistanceBetweenBuildings,
  getCityProductKey,
  getCityProductAveragePrices,
  getInitialShopPrice,
  getShopDailyFinancials,
  getShopProfitLoss,
  getShopSalesCapacity,
  parsePrice,
  planShopSalesDetailed,
  simulateShopSales,
  type CompetitionResidence,
  type CompetitionShop,
  type AvailabilityPricePreview,
  type DynamicPricePreview,
  type CityProductSale,
  type BasketType,
  type SalesResidence,
  type SalesShop,
  type ShopSalesSimulation,
} from '../src/types/commerce.js';
import {
  isSchoolType,
  getProjectedFinalSchoolQualification,
  parseSchoolCycleAction,
  parseSchoolEnrollmentSimulationSettings,
  parseSchoolSettings,
  SCHOOL_RULES,
  SCHOOL_TYPES,
  summarizeSchoolClassProgress,
  type SchoolType,
} from '../src/types/schools.js';
import { runSchoolSystem, simulateSchoolEnrollment } from './school-system.js';
import {
  nextEfficiencyPenalty,
  getMaximumProductionWorkPoints,
  planProduction,
  rollToolDemand,
  routeProductionStockUsage,
} from '../src/types/fishing.js';
import { getDairyFarmEfficiency } from '../src/types/dairy.js';
import {
  BASIC_BASKET_PRODUCT_IDS,
  parseBasicDemandConfig,
} from '../src/types/commerceDemand.js';
import {
  calculateResidenceWellbeingBreakdown,
  calculateResidenceProductWellbeingContributions,
  getAverageWellbeing,
  parseResidenceWellbeingBreakdown,
  getWorkerTechnique,
  type ResidenceProductConsumption,
} from '../src/types/wellbeing.js';
import {
  applyWarehouseStockDelta,
  applyTransferToLinkedBuilding,
  canLinkToWarehouse,
  getBuildingDistance,
  getLogisticsLinkProductStock,
  getTransferEndpoints,
  getTransportDemand,
  getMaxManualTransferQuantity,
  getWarehouseTradeWorkPointBudget,
  isWithinLinkRadius,
  parseWarehouseLink,
  planTransfersDetailed,
  planWarehouseExtensionCollection,
  planWarehouseExtensionSupply,
  planConstructionMaterialRefunds,
  planWarehouseEqualization,
  planWarehouseStockWithdrawal,
  planWarehouseStockWrites,
  planWarehouseTrades,
  LINK_RADIUS,
  type LogisticsLink,
  type TradeWarehouse,
  type WarehouseTrade,
  type WarehouseExtensionStock,
  type WarehouseEqualizationState,
  type ConstructionMaterialRefundStorage,
} from '../src/types/logistics.js';
import {
  getMarketTradeAmounts,
  getMarketTransportWorkPoints,
  getReservedMarketSpoilage,
  parseImportExportTariffs,
  planMarketStockReservation,
  type ImportExportTariffs,
  type MarketStorageStock,
} from '../src/types/exportImportMarket.js';
import {
  advanceGrowth,
  AUTOMATABLE_FARM_TYPES,
  FARM_CROP_RULES,
  FARM_CROP_TYPES,
  getDailyWorkRatio,
  getHarvestWorkPointsUntilDeadline,
  getHarvestDay,
  getObservedFarmWorkPointsPerUnit,
  isAutomatableFarmType,
  isFarmCropType,
  parseFarmAutomationSettings,
  planHarvest,
  shouldStartAutomatedCrop,
  type Crop,
  type FarmCropType,
} from '../src/types/farming.js';
import {
  MAX_WAREHOUSE_PRICE,
  getFirstWarehouseStartingStock,
  parseWarehouseAutomationSettings,
  parseWarehouseSetting,
  supportsWarehouseSupplier,
} from '../src/types/warehouse.js';
import { GAME_RULES } from '../src/generated/gameConfig.js';
import { planDailySpoilage, PRODUCTS, type ProductDefinition } from '../src/types/product.js';
import {
  allocateFestivalImmigrants,
  allocateImmigrants,
  getPersonalImmigrantArrivals,
  getCityPopulation,
  IMMIGRATION_POPULATION_LIMIT,
  PERSONAL_IMMIGRATION_LIMIT,
} from '../src/types/immigration.js';
import {
  planMonthlyPopulationChange,
  type PopulationCity,
  type PopulationResidence,
} from '../src/types/population.js';
import {
  calculateResidenceAppealsFromIncome,
  calculateResidenceAppeals,
  calculateResidenceBenefit,
  calculateResidenceBenefits,
  getAssociatedResidenceBenefit,
  getResidenceBenefitIncome,
  planResidenceRelocations,
  type ResidenceBenefitTarget,
  type ResidenceEmploymentOffer,
  type ResidenceIncomeAppealCandidate,
  type ResidenceRelocation,
} from '../src/types/residence-relocation.js';
import {
  addNewResidentsToResidence,
  evacuateResidentsFromResidence,
  ensureInitialExtraordinaryResidents,
  getActiveResidentCounts,
  initializeResidentPopulation,
  reallocateResidentQualifications,
  removeOrdinaryResidentsFromCity,
  transitionResidentPopulationForYear,
} from './resident-qualifications.js';
import { DEFAULT_TILE_LIST } from '../src/utils/tileAssets.js';
import { createMapGenerator } from '../src/utils/mapGenerator.js';
import { WORLD_CONFIG } from '../src/utils/worldConfig.js';

loadDotEnv({
  path: [resolve(process.cwd(), '.env.local'), resolve(process.cwd(), '.env')],
});

const PORT = Number(process.env.PORT ?? 3001);
const websocketUsers = new WeakMap<object, string>();
const websocketWorldDeltaSupport = new WeakMap<WebSocket, boolean>();
const websocketCityRoadSyncSupport = new WeakMap<WebSocket, boolean>();
const websocketCityBuildingSyncSupport = new WeakMap<WebSocket, boolean>();
const MAP = {
  width: WORLD_CONFIG.width,
  height: WORLD_CONFIG.height,
  seed: WORLD_CONFIG.seed,
};
const mapGenerator = createMapGenerator(WORLD_CONFIG, DEFAULT_TILE_LIST);
let demandBasicByProduct = new Map<string, number>();
const landTileIds = new Set(
  DEFAULT_TILE_LIST.filter((tile) => tile.category === 'land').map((tile) => tile.id),
);
const RESIDENCE_BUILDING_TYPES = Object.values(RESIDENCES)
  .filter((definition) => definition.kind === 'residence')
  .map((definition) => definition.type);
const FIXED_PRODUCTION_RESIDENCE_TYPES = Object.values(RESIDENCES)
  .filter(
    (definition) =>
      definition.kind === 'residence' &&
      definition.fixedResidentWorkers === true &&
      Boolean(definition.production && definition.stockProductId),
  )
  .map((definition) => definition.type);
const FIXED_PRODUCTION_RESIDENCE_TYPES_SQL =
  `ARRAY[${FIXED_PRODUCTION_RESIDENCE_TYPES.map((type) => `'${type}'`).join(', ')}]::text[]`;
const FIXED_PRODUCTION_RESIDENCE_TYPE_SET = new Set(FIXED_PRODUCTION_RESIDENCE_TYPES);

function isFixedProductionResidence(type: ResidenceType): boolean {
  return FIXED_PRODUCTION_RESIDENCE_TYPE_SET.has(type);
}

const RENT_CHARGING_RESIDENCE_TYPES = Object.values(RESIDENCES)
  .filter((definition) => definition.kind === 'residence' && definition.chargesRent !== false)
  .map((definition) => definition.type);
const FARM_BUILDING_TYPES = Object.values(RESIDENCES)
  .filter((definition) => definition.kind === 'farm')
  .map((definition) => definition.type);
const PRODUCTION_BUILDING_TYPES = Object.values(RESIDENCES)
  .filter((definition) => Boolean(definition.production))
  .map((definition) => definition.type);
const PRODUCT_PRODUCER_DEFINITIONS = Object.values(RESIDENCES).filter(
  (definition) => Boolean(
    (definition.stockProductId || definition.selectableOutputProducts) &&
      (definition.production || definition.cropRule),
  ),
);
const PRODUCT_PRODUCER_TYPES = PRODUCT_PRODUCER_DEFINITIONS.map((definition) => definition.type);
const CLOCK_LEADER_KEY = 'valdora:clock:leader';
const PRESENCE_KEY = 'valdora:presence';
const SNAPSHOT_CHANNEL = 'valdora:world:snapshots';
const CITIES_CHANNEL = 'valdora:world:cities';
const ROAD_CHANGES_CHANNEL = 'valdora:world:road-changes';
const WORLD_SYNC_STATE_KEY = 'valdora:world:sync-state';
const WORLD_SYNC_LOCK_KEY = 'valdora:world:sync-lock';
const WORLD_SYNC_LOCK_LEASE_SECONDS = 60;
const WORLD_SYNC_LOCK_WAIT_MS = 90_000;
const PERFORMANCE_LOGS_KEY = 'valdora:world:performance-logs';
const PERFORMANCE_LOG_LIMIT = 100;
const PERFORMANCE_LOG_TTL_SECONDS = 7 * 24 * 60 * 60;
const LEADERBOARD_HISTORY_DAYS = 365;
const CONSTRUCTION_MATERIAL_PRODUCT_IDS = ['wood', 'stone', 'iron', 'steel'] as const;
const WEBSOCKET_TRAFFIC_KEY_PREFIX = 'valdora:world:websocket-traffic:';
const WEBSOCKET_TRAFFIC_TTL_SECONDS = 8 * 24 * 60 * 60;
const WEBSOCKET_TRAFFIC_WINDOW_HOURS = 24;
const DATABASE_QUERY_TRAFFIC_KEY_PREFIX = 'valdora:world:database-query-traffic:';
const DATABASE_QUERY_LABELS_KEY = 'valdora:world:database-query-labels';
const DATABASE_QUERY_TRAFFIC_TTL_SECONDS = 8 * 24 * 60 * 60;
const DATABASE_QUERY_TRAFFIC_WINDOW_HOURS = 24;
const INSTANCE_ID = randomUUID();
const PRESENCE_TTL_MS = 35_000;
types.setTypeParser(types.builtins.NUMERIC, (value) => Number(value));

interface PerformanceEntityCounts {
  residences: number;
  workplaces: number;
  shops: number;
  warehouses: number;
}

interface PerformanceLogRecord {
  id: string;
  cycleId: string;
  gameDay: string;
  phase: string;
  stage: string;
  recordedAt: string;
  durationMs: number;
  databaseMs: number;
  lockWaitMs: number;
  queryCount: number;
  counts: PerformanceEntityCounts;
  status: 'ok' | 'error';
}

const performanceMetricsContext = new AsyncLocalStorage<PerformanceLogRecord>();

interface PendingDatabaseQueryTraffic {
  hour: string;
  queryId: string;
  statement: string;
  calls: number;
  responseBytes: number;
}

const pendingDatabaseQueryTraffic = new Map<string, PendingDatabaseQueryTraffic>();

function getDatabaseQueryHourKey(timestamp: number): string {
  return new Date(timestamp).toISOString().slice(0, 13);
}

function getDatabaseQueryIdentity(argument: unknown): DatabaseQueryIdentity | null {
  if (typeof argument === 'string') return identifyDatabaseQuery(argument);
  if (
    typeof argument === 'object' &&
    argument !== null &&
    'text' in argument &&
    typeof argument.text === 'string'
  ) {
    return identifyDatabaseQuery(argument.text);
  }
  return null;
}

function recordDatabaseQueryTraffic(
  identity: DatabaseQueryIdentity,
  responseBytes: number,
  timestamp = Date.now(),
): void {
  const hour = getDatabaseQueryHourKey(timestamp);
  const key = `${hour}:${identity.id}`;
  const pending = pendingDatabaseQueryTraffic.get(key);
  if (pending) {
    pending.calls += 1;
    pending.responseBytes += responseBytes;
    return;
  }
  pendingDatabaseQueryTraffic.set(key, {
    hour,
    queryId: identity.id,
    statement: identity.statement,
    calls: 1,
    responseBytes,
  });
}

function trackDatabaseQuery(method: Function, target: object, args: unknown[]): unknown {
  const metrics = performanceMetricsContext.getStore();
  if (args.some((argument) => typeof argument === 'function')) {
    return Reflect.apply(method, target, args);
  }
  const identity = getDatabaseQueryIdentity(args[0]);
  if (!metrics && !identity) return Reflect.apply(method, target, args);
  if (metrics) metrics.queryCount += 1;
  const startedAt = performance.now();
  const finish = (result?: unknown) => {
    if (metrics) metrics.databaseMs += performance.now() - startedAt;
    if (identity) {
      let responseBytes = 0;
      try {
        if (
          typeof result === 'object' &&
          result !== null &&
          'rows' in result &&
          Array.isArray(result.rows)
        ) {
          responseBytes = estimateDatabaseResponseBytes(result.rows);
        }
      } catch (error) {
        console.error(`Não foi possível estimar a resposta SQL ${identity.id}:`, error);
      }
      recordDatabaseQueryTraffic(identity, responseBytes);
    }
  };
  try {
    const result = Reflect.apply(method, target, args);
    if (
      result !== null &&
      (typeof result === 'object' || typeof result === 'function') &&
      'then' in result &&
      typeof Reflect.get(result, 'then') === 'function'
    ) {
      return Reflect.apply(Reflect.get(result, 'then'), result, [
        (value: unknown) => {
          finish(value);
          return value;
        },
        (error: unknown) => {
          finish();
          throw error;
        },
      ]);
    }
    finish(result);
    return result;
  } catch (error) {
    finish();
    throw error;
  }
}

function instrumentPoolClient(client: PoolClient): PoolClient {
  return new Proxy(client, {
    get(target, property) {
      const value = Reflect.get(target, property, target);
      if (property === 'query' && typeof value === 'function') {
        return (...args: unknown[]) => trackDatabaseQuery(value, target, args);
      }
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}

function instrumentPool(target: Pool): Pool {
  return new Proxy(target, {
    get(target, property) {
      const value = Reflect.get(target, property, target);
      if (property === 'query' && typeof value === 'function') {
        return (...args: unknown[]) => trackDatabaseQuery(value, target, args);
      }
      if (property === 'connect' && typeof value === 'function') {
        return (...args: unknown[]) => {
          const result = Reflect.apply(value, target, args);
          if (result !== null && typeof result === 'object' && 'then' in result) {
            const then = Reflect.get(result, 'then');
            if (typeof then === 'function') {
              return Reflect.apply(then, result, [
                (client: PoolClient) => instrumentPoolClient(client),
              ]);
            }
          }
          return result;
        };
      }
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}

const defaultDatabaseUrl = 'postgres://valdora:valdora_dev_password@localhost:5432/valdora';
const databaseUrl = process.env.DATABASE_URL ?? defaultDatabaseUrl;
const pool = instrumentPool(
  new Pool({
    connectionString: databaseUrl,
  }),
);
const authPool = pool;
const redis = createClient({ url: process.env.REDIS_URL ?? 'redis://localhost:6379' });
const subscriber = redis.duplicate();
const clients = new Set<WebSocket>();
const websocketReconnects = new WeakMap<WebSocket, boolean>();
const websocketWorldInitialized = new WeakMap<WebSocket, boolean>();
const websocketTrafficLastAccountedAt = new WeakMap<WebSocket, number>();
const websocketRoadCity = new WeakMap<WebSocket, string>();
const websocketRoadViewRequestId = new WeakMap<WebSocket, number>();
const websocketVisibleBuildingIds = new WeakMap<WebSocket, Set<string>>();
const websocketWorldRevision = new WeakMap<WebSocket, number>();
type WebSocketTrafficCounter =
  | 'connections'
  | 'reconnections'
  | 'connectionMilliseconds'
  | 'snapshotMessages'
  | 'snapshotPayloadBytes'
  | 'worldUpdateMessages'
  | 'worldUpdatePayloadBytes'
  | 'cityRoadUpdateMessages'
  | 'cityRoadUpdatePayloadBytes';
interface PendingWebSocketTraffic {
  counters: Partial<Record<WebSocketTrafficCounter, number>>;
  peakConcurrentConnections: number;
}
const pendingWebSocketTraffic = new Map<string, PendingWebSocketTraffic>();
const app = express();
const server = createServer(app);
const websocketServer = new WebSocketServer({ noServer: true });

function getWebSocketTrafficHourKey(timestamp: number): string {
  return new Date(timestamp).toISOString().slice(0, 13);
}

function getPendingWebSocketTraffic(timestamp: number): PendingWebSocketTraffic {
  const hour = getWebSocketTrafficHourKey(timestamp);
  let pending = pendingWebSocketTraffic.get(hour);
  if (!pending) {
    pending = { counters: {}, peakConcurrentConnections: 0 };
    pendingWebSocketTraffic.set(hour, pending);
  }
  return pending;
}

function recordWebSocketTrafficCounter(
  timestamp: number,
  counter: WebSocketTrafficCounter,
  amount: number,
): void {
  const pending = getPendingWebSocketTraffic(timestamp);
  pending.counters[counter] = (pending.counters[counter] ?? 0) + amount;
}

function recordWebSocketMessage(
  messageType: 'snapshot' | 'worldUpdate' | 'cityRoadUpdate',
  payload: string,
): void {
  const bytes = Buffer.byteLength(payload, 'utf8');
  const fields = {
    snapshot: ['snapshotMessages', 'snapshotPayloadBytes'],
    worldUpdate: ['worldUpdateMessages', 'worldUpdatePayloadBytes'],
    cityRoadUpdate: ['cityRoadUpdateMessages', 'cityRoadUpdatePayloadBytes'],
  } as const;
  const [messageCounter, byteCounter] = fields[messageType];
  const timestamp = Date.now();
  recordWebSocketTrafficCounter(timestamp, messageCounter, 1);
  recordWebSocketTrafficCounter(timestamp, byteCounter, bytes);
}

function accountWebSocketConnectionTime(websocket: WebSocket, timestamp: number): void {
  const lastAccountedAt = websocketTrafficLastAccountedAt.get(websocket);
  if (lastAccountedAt === undefined) return;

  let segmentStart = lastAccountedAt;
  while (segmentStart < timestamp) {
    const date = new Date(segmentStart);
    const nextHour = Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate(),
      date.getUTCHours() + 1,
    );
    const segmentEnd = Math.min(timestamp, nextHour);
    recordWebSocketTrafficCounter(
      segmentStart,
      'connectionMilliseconds',
      segmentEnd - segmentStart,
    );
    segmentStart = segmentEnd;
  }
  websocketTrafficLastAccountedAt.set(websocket, timestamp);
}

async function flushWebSocketTraffic(): Promise<void> {
  const buckets = [...pendingWebSocketTraffic.entries()];
  if (buckets.length === 0) return;
  pendingWebSocketTraffic.clear();

  let peakConnections = 0;
  try {
    await redis.zRemRangeByScore(PRESENCE_KEY, '-inf', Date.now());
    peakConnections = await redis.zCard(PRESENCE_KEY);
  } catch (error) {
    console.error('Não foi possível medir conexões WebSocket simultâneas:', error);
  }

  for (const [hour, pending] of buckets) {
    const key = `${WEBSOCKET_TRAFFIC_KEY_PREFIX}${hour}`;
    if (hour === getWebSocketTrafficHourKey(Date.now())) {
      pending.peakConcurrentConnections = Math.max(
        pending.peakConcurrentConnections,
        peakConnections,
      );
    }
    const argumentsList = Object.entries(pending.counters).flatMap(([field, value]) => [
      field,
      String(Math.round(value)),
    ]);
    argumentsList.push(
      'peakConcurrentConnections',
      String(pending.peakConcurrentConnections),
      String(WEBSOCKET_TRAFFIC_TTL_SECONDS),
    );
    try {
      await redis.eval(
        `for i = 1, #ARGV - 2, 2 do
           redis.call('HINCRBY', KEYS[1], ARGV[i], ARGV[i + 1])
         end
         local peak = tonumber(ARGV[#ARGV - 1])
         local current = tonumber(redis.call('HGET', KEYS[1], 'peakConcurrentConnections')) or 0
         if peak > current then
           redis.call('HSET', KEYS[1], 'peakConcurrentConnections', peak)
         end
         redis.call('EXPIRE', KEYS[1], ARGV[#ARGV])
         return 1`,
        { keys: [key], arguments: argumentsList },
      );
    } catch (error) {
      const current = pendingWebSocketTraffic.get(hour);
      if (current) {
        for (const [field, value] of Object.entries(pending.counters)) {
          const counter = field as WebSocketTrafficCounter;
          current.counters[counter] = (current.counters[counter] ?? 0) + (value ?? 0);
        }
        current.peakConcurrentConnections = Math.max(
          current.peakConcurrentConnections,
          pending.peakConcurrentConnections,
        );
      } else {
        pendingWebSocketTraffic.set(hour, pending);
      }
      console.error('Não foi possível persistir as métricas de tráfego WebSocket:', error);
    }
  }
}

async function getWebSocketTrafficSnapshot(): Promise<WebSocketTrafficSnapshot> {
  const now = Date.now();
  const hours = Array.from({ length: WEBSOCKET_TRAFFIC_WINDOW_HOURS }, (_, index) => {
    const timestamp = now - index * 60 * 60 * 1000;
    return {
      timestamp,
      hour: getWebSocketTrafficHourKey(timestamp),
      key: `${WEBSOCKET_TRAFFIC_KEY_PREFIX}${getWebSocketTrafficHourKey(timestamp)}`,
    };
  }).reverse();
  const [storedMetrics] = await Promise.all([
    Promise.all(hours.map(({ key }) => redis.hGetAll(key))),
    redis.zRemRangeByScore(PRESENCE_KEY, '-inf', now),
  ]);
  const activeConnections = await redis.zCard(PRESENCE_KEY);
  return {
    activeConnections,
    hours: hours.map(({ hour }, index): WebSocketTrafficHour => {
      const metrics = storedMetrics[index];
      return {
        hour,
        connections: Number(metrics.connections ?? 0),
        reconnections: Number(metrics.reconnections ?? 0),
        connectionHours: Number(metrics.connectionMilliseconds ?? 0) / 3_600_000,
        peakConcurrentConnections: Number(metrics.peakConcurrentConnections ?? 0),
        snapshots: {
          messages: Number(metrics.snapshotMessages ?? 0),
          payloadBytes: Number(metrics.snapshotPayloadBytes ?? 0),
        },
        worldUpdates: {
          messages: Number(metrics.worldUpdateMessages ?? 0),
          payloadBytes: Number(metrics.worldUpdatePayloadBytes ?? 0),
        },
        cityRoadUpdates: {
          messages: Number(metrics.cityRoadUpdateMessages ?? 0),
          payloadBytes: Number(metrics.cityRoadUpdatePayloadBytes ?? 0),
        },
      };
    }),
  };
}

async function flushDatabaseQueryTraffic(): Promise<void> {
  const pending = [...pendingDatabaseQueryTraffic.entries()];
  if (pending.length === 0) return;
  pendingDatabaseQueryTraffic.clear();

  const byHour = new Map<string, PendingDatabaseQueryTraffic[]>();
  for (const [, metric] of pending) {
    const bucket = byHour.get(metric.hour) ?? [];
    bucket.push(metric);
    byHour.set(metric.hour, bucket);
  }

  try {
    const transaction = redis.multi();
    for (const [hour, metrics] of byHour) {
      const key = `${DATABASE_QUERY_TRAFFIC_KEY_PREFIX}${hour}`;
      for (const metric of metrics) {
        transaction
          .hIncrBy(key, `${metric.queryId}:calls`, metric.calls)
          .hIncrBy(key, `${metric.queryId}:responseBytes`, metric.responseBytes)
          .hSet(DATABASE_QUERY_LABELS_KEY, metric.queryId, metric.statement);
      }
      transaction.expire(key, DATABASE_QUERY_TRAFFIC_TTL_SECONDS);
    }
    transaction.expire(DATABASE_QUERY_LABELS_KEY, DATABASE_QUERY_TRAFFIC_TTL_SECONDS);
    await transaction.exec();
  } catch (error) {
    for (const [key, metric] of pending) {
      const current = pendingDatabaseQueryTraffic.get(key);
      if (current) {
        current.calls += metric.calls;
        current.responseBytes += metric.responseBytes;
      } else {
        pendingDatabaseQueryTraffic.set(key, metric);
      }
    }
    console.error('Não foi possível persistir as métricas de respostas SQL:', error);
  }
}

async function getDatabaseQueryTrafficSnapshot(): Promise<DatabaseQueryTrafficSnapshot> {
  const now = Date.now();
  const hours = Array.from({ length: DATABASE_QUERY_TRAFFIC_WINDOW_HOURS }, (_, index) => {
    const timestamp = now - index * 60 * 60 * 1000;
    return {
      hour: getDatabaseQueryHourKey(timestamp),
      key: `${DATABASE_QUERY_TRAFFIC_KEY_PREFIX}${getDatabaseQueryHourKey(timestamp)}`,
    };
  }).reverse();
  const [storedMetrics, labels] = await Promise.all([
    Promise.all(hours.map(({ key }) => redis.hGetAll(key))),
    redis.hGetAll(DATABASE_QUERY_LABELS_KEY),
  ]);
  const totals = new Map<string, { calls: number; responseBytes: number }>();
  for (const bucket of storedMetrics) {
    for (const [field, value] of Object.entries(bucket)) {
      const separator = field.lastIndexOf(':');
      if (separator < 0) continue;
      const queryId = field.slice(0, separator);
      const counter = field.slice(separator + 1);
      const total = totals.get(queryId) ?? { calls: 0, responseBytes: 0 };
      if (counter === 'calls') total.calls += Number(value);
      if (counter === 'responseBytes') total.responseBytes += Number(value);
      totals.set(queryId, total);
    }
  }
  const totalCalls = [...totals.values()].reduce((sum, metric) => sum + metric.calls, 0);
  const totalResponseBytes = [...totals.values()].reduce(
    (sum, metric) => sum + metric.responseBytes,
    0,
  );
  const queries: DatabaseQueryTrafficEntry[] = [...totals.entries()]
    .map(([id, metric]) => ({
      id,
      statement: labels[id] ?? 'Consulta sem texto disponível',
      ...metric,
      averageResponseBytes:
        metric.calls > 0 ? Math.round(metric.responseBytes / metric.calls) : 0,
    }))
    .sort((left, right) => right.responseBytes - left.responseBytes)
    .slice(0, 25);

  return {
    windowHours: DATABASE_QUERY_TRAFFIC_WINDOW_HOURS,
    totalCalls,
    totalResponseBytes,
    queries,
  };
}

const databaseQueryTrafficTimer = setInterval(() => {
  void flushDatabaseQueryTraffic();
}, 10_000);

const websocketTrafficTimer = setInterval(() => {
  const now = Date.now();
  for (const websocket of clients) accountWebSocketConnectionTime(websocket, now);
  void flushWebSocketTraffic();
}, 10_000);

function emptyPerformanceCounts(): PerformanceEntityCounts {
  return { residences: 0, workplaces: 0, shops: 0, warehouses: 0 };
}

function getPerformanceEntityCounts(
  buildings: { building_type: ResidenceType; desired_workers: number; status: string }[],
): PerformanceEntityCounts {
  return buildings.reduce((counts, building) => {
    const definition = getResidenceDefinition(building.building_type);
    if (definition?.kind === 'residence') counts.residences += 1;
    if (definition?.kind === 'shop') counts.shops += 1;
    if (definition?.kind === 'warehouse') counts.warehouses += 1;
    if (
      building.desired_workers > 0 &&
      (definition?.kind !== 'residence' || building.status === 'under_construction')
    ) {
      counts.workplaces += 1;
    }
    return counts;
  }, emptyPerformanceCounts());
}

function getWorldPerformanceEntityCounts(
  buildings: Pick<ResidentialBuilding, 'type' | 'desiredWorkers' | 'status'>[],
): PerformanceEntityCounts {
  return buildings.reduce((counts, building) => {
    const definition = getResidenceDefinition(building.type);
    if (definition?.kind === 'residence') counts.residences += 1;
    if (definition?.kind === 'shop') counts.shops += 1;
    if (getResidenceDefinition(building.type)?.kind === 'warehouse') counts.warehouses += 1;
    if (
      building.desiredWorkers > 0 &&
      (definition?.kind !== 'residence' || building.status === 'under_construction')
    ) {
      counts.workplaces += 1;
    }
    return counts;
  }, emptyPerformanceCounts());
}

async function persistPerformanceLog(log: PerformanceLogRecord): Promise<void> {
  await redis
    .multi()
    .lPush(PERFORMANCE_LOGS_KEY, JSON.stringify(log))
    .lTrim(PERFORMANCE_LOGS_KEY, 0, PERFORMANCE_LOG_LIMIT - 1)
    .expire(PERFORMANCE_LOGS_KEY, PERFORMANCE_LOG_TTL_SECONDS)
    .exec();
}

async function measurePerformanceStage<T>(
  stage: string,
  phase: string,
  gameDay: string,
  cycleId: string,
  counts: PerformanceEntityCounts,
  operation: () => Promise<T>,
  lockWaitMs = 0,
  falseResultIsError = false,
  initialQueryCount = 0,
): Promise<T> {
  const log: PerformanceLogRecord = {
    id: randomUUID(),
    cycleId,
    gameDay,
    phase,
    stage,
    recordedAt: new Date().toISOString(),
    durationMs: 0,
    databaseMs: 0,
    lockWaitMs: Math.round(lockWaitMs * 10) / 10,
    queryCount: initialQueryCount,
    counts,
    status: 'ok',
  };
  const startedAt = performance.now();
  try {
    const result = await performanceMetricsContext.run(log, operation);
    if (falseResultIsError && result === false) log.status = 'error';
    return result;
  } catch (error) {
    log.status = 'error';
    throw error;
  } finally {
    log.durationMs = Math.round((performance.now() - startedAt) * 10) / 10;
    log.databaseMs = Math.round(log.databaseMs * 10) / 10;
    void persistPerformanceLog(log).catch((error: unknown) => {
      console.error(`Não foi possível registrar a métrica da etapa ${stage}:`, error);
    });
  }
}

interface AuthConfig {
  jwks: ReturnType<typeof createRemoteJWKSet>;
  issuer: string;
}

interface CityAssembly {
  id: string;
  name: string;
  centerX: number;
  centerY: number;
  minimumWage: number;
  population: number;
  populationChangeLastMonth?: number;
  wellbeing: number;
  economy: number;
  zones: CityZone[];
  lawProposalSummary?: string[];
}

type CityZoneInput = CityZoneBounds & { type: CityZoneType };
type ResidentialBuildingRow = {
  id: string;
  building_type: ResidenceType;
  active: boolean;
  road_connected: boolean;
  building_number: number;
  tile_x: number;
  tile_y: number;
  city_id: string;
  status: ResidentialBuilding['status'];
  started_at: Date;
  construction_started_world_time: Date | null;
  completed_at: Date | null;
  wage: number;
  wage_by_technique: boolean;
  wage_per_technique_rate: number;
  city_minimum_wage: number;
  work_hours_per_day: number;
  rent: number;
  residence_production_daily_income: number;
  occupants: number;
  wellbeing: number;
  desired_workers: number;
  fixed_desired_workers: number;
  desired_workers_by_work_points: boolean;
  desired_work_points_per_day: number;
  max_work_points_enabled: boolean;
  max_work_points_target: number;
  minimum_worker_technique: number;
  work_points_done: number;
  price: number;
  dynamic_price_enabled: boolean;
  dynamic_availability_enabled: boolean;
  school_class_size: number;
  school_min_student_qa: number;
  school_min_teacher_qa: number;
  school_cycle_active: boolean;
  galpao_collect_active: boolean;
  galpao_equalization_active: boolean;
  stock: number;
  stock_levels: StockLevels;
  warehouse_ids: string[];
  tool_stock: number;
  wood_stock: number;
  iron_stock: number;
  charcoal_stock: number;
  sugarcane_stock: number;
  input_stocks: Record<string, number>;
  selected_input_product_id: string | null;
  selected_stock_product_id: string | null;
  efficiency_penalty: number;
  crop_phase: Crop['phase'] | null;
  crop_planted_day: string | null;
  crop_ratio_sum: number;
  crop_days: number;
  crop_yield: number;
  crop_harvested: number;
  farm_auto_planting_enabled: boolean;
  farm_auto_planting_months: number[];
  farm_planting_workers: number;
  farm_planting_workers_by_work_points: boolean;
  farm_planting_work_points_per_day: number;
  farm_harvest_workers: number;
  farm_harvest_workers_by_work_points: boolean;
  farm_harvest_work_points_per_day: number;
  farm_harvest_workers_by_end_date: boolean;
  farm_harvest_deadline_months: number[];
  employed: number;
  average_income: number;
  average_worker_technique: number | null;
  owner_name?: string | null;
  created_by?: string;
};

const CITY_RESIDENCE_TYPES = Object.values(RESIDENCES)
  .filter((definition) => definition.kind === 'residence')
  .map((definition) => definition.type);
const CITY_AVERAGE_WELLBEING_SQL = (cityId: string) => `COALESCE((
  SELECT SUM(home.occupants * home.wellbeing) / NULLIF(SUM(home.occupants), 0)
  FROM all_buildings home
  WHERE home.city_id = ${cityId}
    AND home.status = 'completed'
    AND home.building_type = ANY(ARRAY[${CITY_RESIDENCE_TYPES.map((type) => `'${type}'`).join(', ')}]::text[])
), 0)::float8`;

function getCityWellbeingById(
  residences: readonly {
    city_id: string;
    building_type: ResidenceType;
    status: ResidentialBuilding['status'];
    occupants: number;
    wellbeing: number;
  }[],
): Map<string, number> {
  const residencesByCity = new Map<string, { occupants: number; wellbeing: number }[]>();
  for (const residence of residences) {
    if (
      residence.status !== 'completed' ||
      getResidenceDefinition(residence.building_type)?.kind !== 'residence'
    ) continue;
    const cityResidences = residencesByCity.get(residence.city_id) ?? [];
    cityResidences.push({
      occupants: residence.occupants,
      wellbeing: residence.wellbeing,
    });
    residencesByCity.set(residence.city_id, cityResidences);
  }
  return new Map(
    [...residencesByCity].map(([cityId, cityResidences]) => [
      cityId,
      getAverageWellbeing(cityResidences),
    ]),
  );
}

const AVERAGE_WORKER_TECHNIQUE_SQL = (buildingId: string) => `(SELECT
             SUM(j.count * COALESCE(j.temporary_worker_technique, CASE
               WHEN LEAST(200::float8, GREATEST(0::float8, home.wellbeing)) <= 100
                 THEN 10 * (1 + LEAST(200::float8, GREATEST(0::float8, home.wellbeing)) / 100)
               WHEN LEAST(200::float8, GREATEST(0::float8, home.wellbeing)) <= 125
                 THEN 10 * (2 + (LEAST(200::float8, GREATEST(0::float8, home.wellbeing)) - 100) / 25)
               WHEN LEAST(200::float8, GREATEST(0::float8, home.wellbeing)) <= 150
                 THEN 10 * (3 + (LEAST(200::float8, GREATEST(0::float8, home.wellbeing)) - 125) / 25)
               WHEN LEAST(200::float8, GREATEST(0::float8, home.wellbeing)) <= 162
                 THEN 10 * (4 + (LEAST(200::float8, GREATEST(0::float8, home.wellbeing)) - 150) / 12)
               WHEN LEAST(200::float8, GREATEST(0::float8, home.wellbeing)) <= 177
                 THEN 10 * (5 + (LEAST(200::float8, GREATEST(0::float8, home.wellbeing)) - 162) / 15)
               WHEN LEAST(200::float8, GREATEST(0::float8, home.wellbeing)) <= 189
                 THEN 10 * (6 + (LEAST(200::float8, GREATEST(0::float8, home.wellbeing)) - 177) / 12)
               WHEN LEAST(200::float8, GREATEST(0::float8, home.wellbeing)) <= 197
                 THEN 10 * (7 + (LEAST(200::float8, GREATEST(0::float8, home.wellbeing)) - 189) / 8)
               ELSE 10 * (8 + (LEAST(200::float8, GREATEST(0::float8, home.wellbeing)) - 197) / 3)
             END)) / NULLIF(SUM(j.count), 0)
   FROM job_assignments j
   LEFT JOIN all_buildings home ON home.id = j.residence_id
   WHERE j.workplace_id = ${buildingId})`;

function getFarmHarvestWorkPointsTarget(
  buildingType: string,
  yieldUnits: number,
  harvested: number,
  currentDay: string,
  deadlineMonths: readonly number[],
): number {
  if (!isFarmCropType(buildingType)) {
    throw new RangeError(`A construção ${buildingType} não possui regra de colheita.`);
  }
  return getHarvestWorkPointsUntilDeadline(
    { phase: 'harvesting', yieldUnits, harvested },
    currentDay,
    deadlineMonths,
    FARM_CROP_RULES[buildingType],
  );
}

const ALL_BUILDING_COLUMNS = `id, building_type, building_number, tile_x, tile_y, city_id, status, started_at, construction_started_world_time, completed_at, wage, wage_by_technique, wage_per_technique_rate,
  active, road_connected,
  (SELECT minimum_wage FROM city_assemblies WHERE id = all_buildings.city_id) AS city_minimum_wage,
  work_hours_per_day, minimum_worker_technique, rent, occupants, wellbeing, desired_workers,
  fixed_desired_workers, desired_workers_by_work_points, desired_work_points_per_day,
  max_work_points_enabled, max_work_points_target,
  work_points_done, price, school_class_size, school_min_student_qa, school_min_teacher_qa,
  dynamic_price_enabled,
  dynamic_availability_enabled,
  school_cycle_active, galpao_collect_active, galpao_equalization_active,
  stock, stock_levels, tool_stock, wood_stock, iron_stock, charcoal_stock, sugarcane_stock, selected_input_product_id,
  selected_stock_product_id, residence_production_daily_income,
  COALESCE((SELECT array_agg(link.warehouse_id::text ORDER BY link.warehouse_id)
            FROM building_warehouse_links link
            WHERE link.building_id = all_buildings.id), ARRAY[]::text[]) AS warehouse_ids,
  COALESCE((SELECT jsonb_object_agg(input.product_id, input.quantity)
            FROM building_input_stock input
            WHERE input.building_id = all_buildings.id), '{}'::jsonb) AS input_stocks,
  efficiency_penalty,
  farm_auto_planting_enabled, farm_auto_planting_months,
  farm_planting_workers, farm_planting_workers_by_work_points, farm_planting_work_points_per_day,
  farm_harvest_workers, farm_harvest_workers_by_work_points, farm_harvest_work_points_per_day,
  farm_harvest_workers_by_end_date, farm_harvest_deadline_months,
  crop_phase, to_char(crop_planted_day, 'YYYY-MM-DD') AS crop_planted_day, crop_ratio_sum, crop_days,
  crop_yield, crop_harvested,
  (SELECT COALESCE(SUM(j.count), 0)::int FROM job_assignments j
   WHERE j.workplace_id = all_buildings.id OR j.residence_id = all_buildings.id) AS employed,
  ${AVERAGE_WORKER_TECHNIQUE_SQL('all_buildings.id')} AS average_worker_technique,
  CASE WHEN all_buildings.building_type = ANY(${FIXED_PRODUCTION_RESIDENCE_TYPES_SQL})
       THEN all_buildings.residence_production_daily_income
       ELSE COALESCE((SELECT SUM(j.count * w.wage) FROM job_assignments j
            JOIN all_buildings w ON w.id = j.workplace_id
            WHERE j.residence_id = all_buildings.id)
       / NULLIF((SELECT SUM(j.count) FROM job_assignments j
                 WHERE j.residence_id = all_buildings.id), 0),
           0)::float8
  END AS average_income`;

function getMaxWorkPointsTarget(
  building: ResidentialBuildingRow,
  latestWarehouseDemand = 0,
  warehouseMonthAverageDemand = 0,
  latestWarehouseWorkPoints = 0,
): number {
  const mode = getMaxWorkPointsMode(building.building_type);
  if (mode === 'warehouse') {
    return getWarehouseMaximumWorkPointsTarget(
      latestWarehouseDemand,
      warehouseMonthAverageDemand,
      latestWarehouseWorkPoints,
      building.max_work_points_target,
    );
  }
  if (mode !== 'production') return 0;
  const definition = getResidenceDefinition(building.building_type);
  const production = definition?.production;
  if (!definition || !production) return 0;

  const stockByProduct = { ...building.input_stocks };
  if (stockByProduct.wood === undefined) stockByProduct.wood = building.wood_stock;
  if (stockByProduct.iron === undefined) stockByProduct.iron = building.iron_stock;
  if (stockByProduct.charcoal === undefined) stockByProduct.charcoal = building.charcoal_stock;
  if (stockByProduct.tools === undefined) stockByProduct.tools = building.tool_stock;
  if (stockByProduct.sugarcane === undefined) stockByProduct.sugarcane = building.sugarcane_stock;
  const freeOutputSpace = Math.max(
    0,
    getStockCapacity(
      definition,
      'stock',
      building.stock_levels,
      building.selected_stock_product_id,
    ) - building.stock,
  );
  return getMaximumProductionWorkPoints(production, stockByProduct, freeOutputSpace);
}

function mapResidentialBuilding(
  row: ResidentialBuildingRow,
  cityAverageWellbeing?: number,
): ResidentialBuilding {
  const canCalculateDynamicSettings = cityAverageWellbeing !== undefined;
  const technique = row.average_worker_technique ??
    getWorkerTechnique(cityAverageWellbeing ?? 0);
  const farmAutomation = {
    enabled: row.farm_auto_planting_enabled,
    plantingMonths: row.farm_auto_planting_months,
    plantingWorkers: row.farm_planting_workers,
    plantingWorkersByWorkPoints: row.farm_planting_workers_by_work_points,
    plantingWorkPointsPerDay: row.farm_planting_work_points_per_day,
    harvestWorkers: row.farm_harvest_workers,
    harvestWorkersByWorkPoints: row.farm_harvest_workers_by_work_points,
    harvestWorkPointsPerDay: row.farm_harvest_work_points_per_day,
    harvestWorkersByEndDate: row.farm_harvest_workers_by_end_date,
    harvestDeadlineMonths: row.farm_harvest_deadline_months,
  };
  const maximumWorkers = getMaxDesiredWorkers(row.building_type, row.status);
  const farmPhaseWorkers = (phase: Crop['phase'] | null): number => {
    if (phase === 'growing') {
      return farmAutomation.plantingWorkersByWorkPoints
        ? getWorkersForWorkPoints(
            farmAutomation.plantingWorkPointsPerDay,
            row.work_hours_per_day,
            technique,
            maximumWorkers,
          )
        : farmAutomation.plantingWorkers;
    }
    if (phase === 'harvesting') {
      if (farmAutomation.harvestWorkersByEndDate) return row.desired_workers;
      return farmAutomation.harvestWorkersByWorkPoints
        ? getWorkersForWorkPoints(
            farmAutomation.harvestWorkPointsPerDay,
            row.work_hours_per_day,
            technique,
            maximumWorkers,
          )
        : farmAutomation.harvestWorkers;
    }
    return 0;
  };
  const desiredWorkers = !row.active
    ? 0
    : !canCalculateDynamicSettings
    ? row.desired_workers
    : row.max_work_points_enabled
    ? getWorkersForWorkPoints(
        row.max_work_points_target,
        row.work_hours_per_day,
        technique,
        maximumWorkers,
      )
    : farmAutomation.enabled
    ? farmPhaseWorkers(row.crop_phase)
    : row.desired_workers_by_work_points
      ? getWorkersForWorkPoints(
          row.desired_work_points_per_day,
          row.work_hours_per_day,
          technique,
          maximumWorkers,
        )
      : Math.min(row.fixed_desired_workers, maximumWorkers);
  return {
    id: row.id,
    ownerName: row.owner_name ?? undefined,
    type: row.building_type,
    active: row.active,
    roadConnected: row.road_connected,
    buildingNumber: row.building_number,
    x: row.tile_x,
    y: row.tile_y,
    cityId: row.city_id,
    status: row.status,
    startedAt: row.started_at.toISOString(),
    completedAt: row.completed_at?.toISOString() ?? null,
    wage: row.wage_by_technique && canCalculateDynamicSettings
      ? getTechniqueAdjustedWage(
          row.wage_per_technique_rate,
          technique,
          row.city_minimum_wage,
        )
      : row.wage,
    wageByTechnique: row.wage_by_technique,
    wagePerTechniqueRate: row.wage_per_technique_rate,
    workHoursPerDay: row.work_hours_per_day,
    minimumWorkerTechnique: row.minimum_worker_technique,
    rent: row.rent,
    occupants: row.occupants,
    wellbeing: row.wellbeing,
    desiredWorkers,
    fixedDesiredWorkers: row.fixed_desired_workers,
    desiredWorkersByWorkPoints: row.desired_workers_by_work_points,
    desiredWorkPointsPerDay: row.desired_work_points_per_day,
    maxWorkPointsEnabled: row.max_work_points_enabled,
    maxWorkPointsTarget: row.max_work_points_target,
    workPointsDone: row.work_points_done,
    price: row.price,
    dynamicPriceEnabled: row.dynamic_price_enabled,
    dynamicAvailabilityEnabled: row.dynamic_availability_enabled,
    schoolClassSize: row.school_class_size,
    schoolMinimumStudentQualification: row.school_min_student_qa,
    schoolMinimumTeacherQualification: row.school_min_teacher_qa,
    schoolCycleActive: row.school_cycle_active,
    galpaoCollectActive: row.galpao_collect_active,
    galpaoEqualizationActive: row.galpao_equalization_active,
    stock: row.stock,
    stockLevels: row.stock_levels,
    warehouseIds: row.warehouse_ids,
    toolStock: row.tool_stock,
    woodStock: row.wood_stock,
    ironStock: row.iron_stock,
    charcoalStock: row.charcoal_stock,
    sugarcaneStock: row.sugarcane_stock,
    inputStocks: row.input_stocks,
    selectedInputProductId: row.selected_input_product_id,
    selectedOutputProductId: getSelectedOutputProductId(
      row.building_type,
      row.selected_stock_product_id,
    ),
    efficiencyPenalty: row.efficiency_penalty,
    farmAutomation,
    crop:
      row.crop_phase && row.crop_planted_day
        ? {
            phase: row.crop_phase,
            plantedDay: row.crop_planted_day,
            ratioSum: row.crop_ratio_sum,
            days: row.crop_days,
            yieldUnits: row.crop_yield,
            harvested: row.crop_harvested,
          }
        : null,
    employed: row.employed,
    averageIncome: row.average_income,
    averageWorkerTechnique: row.average_worker_technique,
  };
}

function getStockQuantityForKey(
  building: ResidentialBuildingRow,
  key: StockCapacityKey,
): number {
  if (key === 'stock') return building.stock;
  if (key === 'tools') return building.tool_stock;
  if (key === 'wood') return building.wood_stock;
  if (key === 'iron') return building.iron_stock;
  if (key === 'charcoal') return building.charcoal_stock;
  if (key === 'sugarcane') return building.sugarcane_stock;
  return building.input_stocks[key.slice('input:'.length)] ?? 0;
}

async function getEstimatedMaterialUnitCosts(
  client: PoolClient,
  userId: string,
): Promise<Map<string, number>> {
  const { rows: marketPriceRows } = await client.query<{
    product_id: string;
    average_price: number;
  }>(
    `SELECT settings.product_id, AVG(settings.price)::float8 AS average_price
     FROM warehouse_product_settings settings
     JOIN all_buildings warehouse ON warehouse.id = settings.building_id
     WHERE warehouse.building_type IN ('warehouse', 'silo')
       AND warehouse.status = 'completed'
       AND settings.mode = 'sell'
       AND settings.price > 0
       AND settings.product_id = ANY($1::text[])
     GROUP BY settings.product_id`,
    [CONSTRUCTION_MATERIAL_PRODUCT_IDS],
  );
  const unitCosts = new Map(
    marketPriceRows.map((row) => [row.product_id, row.average_price]),
  );
  const { rows: estimatedCostRows } = await client.query<{
    product_id: string;
    unit_cost: string;
  }>(
    `SELECT product_id, unit_cost::text
     FROM player_product_costs
     WHERE user_id = $1 AND product_id = ANY($2::text[])`,
    [userId, CONSTRUCTION_MATERIAL_PRODUCT_IDS],
  );
  for (const row of estimatedCostRows) {
    unitCosts.set(row.product_id, Number(row.unit_cost));
  }
  return unitCosts;
}

interface PlayerCityProperty {
  cityId: string;
  cityName: string;
  companyValue: number;
  inventoryValue: number;
  ownedTiles: number;
  patrimony: number;
  percentage: number;
}

interface PlayerPropertySnapshot {
  totalPatrimony: number;
  companyValue: number;
  inventoryValue: number;
  walletBalance: number;
  ownedTiles: number;
  cities: PlayerCityProperty[];
}

async function getPlayerPropertySnapshot(
  client: PoolClient,
  userId: string,
  lockWallet = false,
): Promise<PlayerPropertySnapshot> {
  const { rows: cityRows } = await client.query<{ id: string; name: string }>(
    `SELECT city.id, city.name
     FROM city_assemblies AS city
     WHERE EXISTS (
       SELECT 1 FROM all_buildings AS building
       WHERE building.city_id = city.id AND building.created_by = $1
     ) OR EXISTS (
       SELECT 1 FROM road_tiles AS road
       WHERE road.city_id = city.id AND road.created_by = $1
     )
     ORDER BY city.name, city.id`,
    [userId],
  );
  const cityAssets = new Map(
    cityRows.map((city) => [city.id, {
      cityName: city.name,
      companyValue: 0,
      ownedTiles: 0,
      inventory: new Map<string, number>(),
    }]),
  );
  const { rows: buildingRows } = await client.query<{
    city_id: string;
    building_type: ResidenceType;
    tile_count: number;
    stock: number;
    selected_stock_product_id: string | null;
    tool_stock: number;
    wood_stock: number;
    iron_stock: number;
    charcoal_stock: number;
    sugarcane_stock: number;
  }>(
    `SELECT building.city_id, building.building_type, footprint.tile_count,
            building.stock, building.selected_stock_product_id,
            building.tool_stock, building.wood_stock,
            building.iron_stock, building.charcoal_stock, building.sugarcane_stock
     FROM all_buildings AS building
     JOIN building_footprint_catalog AS footprint
       ON footprint.building_type = building.building_type
     WHERE building.created_by = $1`,
    [userId],
  );
  const { rows: warehouseStockRows } = await client.query<{
    city_id: string;
    product_id: string;
    quantity: string;
  }>(
    `SELECT building.city_id, stock.product_id, SUM(stock.quantity)::text AS quantity
     FROM warehouse_stock AS stock
     JOIN all_buildings AS building ON building.id = stock.building_id
     WHERE building.created_by = $1
     GROUP BY building.city_id, stock.product_id`,
    [userId],
  );
  const { rows: inputStockRows } = await client.query<{
    city_id: string;
    product_id: string;
    quantity: string;
  }>(
    `SELECT building.city_id, stock.product_id, SUM(stock.quantity)::text AS quantity
     FROM building_input_stock AS stock
     JOIN all_buildings AS building ON building.id = stock.building_id
     WHERE building.created_by = $1
     GROUP BY building.city_id, stock.product_id`,
    [userId],
  );
  const { rows: roadRows } = await client.query<{ city_id: string; tile_count: string }>(
    `SELECT city_id, COUNT(*)::text AS tile_count
     FROM road_tiles
     WHERE created_by = $1
     GROUP BY city_id`,
    [userId],
  );
  const { rows: costRows } = await client.query<{ product_id: string; unit_cost: string }>(
    `SELECT product_id, unit_cost::text
     FROM player_product_costs
     WHERE user_id = $1`,
    [userId],
  );
  const { rows: marketPriceRows } = await client.query<{
    product_id: string;
    average_price: number;
  }>(
    `SELECT settings.product_id, AVG(settings.price)::float8 AS average_price
     FROM warehouse_product_settings AS settings
     JOIN all_buildings AS warehouse ON warehouse.id = settings.building_id
     WHERE warehouse.building_type IN ('warehouse', 'silo')
       AND warehouse.status = 'completed'
       AND settings.mode = 'sell'
       AND settings.price > 0
     GROUP BY settings.product_id`,
  );
  const walletLockClause = lockWallet ? ' FOR UPDATE' : '';
  const { rows: walletRows } = await client.query<{ balance: string }>(
    `SELECT balance::text FROM player_wallets WHERE user_id = $1${walletLockClause}`,
    [userId],
  );
  const productCosts = new Map(
    costRows.map((row) => [row.product_id, Number(row.unit_cost)]),
  );
  const marketPrices = new Map(
    marketPriceRows.map((row) => [row.product_id, Number(row.average_price)]),
  );
  const addInventory = (cityId: string, productId: string | undefined, quantity: number) => {
    const city = cityAssets.get(cityId);
    if (!city || !productId || quantity <= 0) return;
    city.inventory.set(productId, (city.inventory.get(productId) ?? 0) + quantity);
  };
  for (const building of buildingRows) {
    const city = cityAssets.get(building.city_id);
    if (!city) continue;
    const definition = RESIDENCES[building.building_type];
    city.companyValue += estimateConstructionMaterialValue(
      definition.cost,
      productCosts,
      marketPrices,
    );
    city.ownedTiles += building.tile_count;
    addInventory(
      building.city_id,
      getSelectedOutputProductId(building.building_type, building.selected_stock_product_id) ?? undefined,
      building.stock,
    );
    addInventory(building.city_id, 'tools', building.tool_stock);
    addInventory(building.city_id, 'wood', building.wood_stock);
    addInventory(building.city_id, 'iron', building.iron_stock);
    addInventory(building.city_id, 'charcoal', building.charcoal_stock);
    addInventory(building.city_id, 'sugarcane', building.sugarcane_stock);
  }
  for (const row of warehouseStockRows) {
    addInventory(row.city_id, row.product_id, Number(row.quantity));
  }
  for (const row of inputStockRows) {
    addInventory(row.city_id, row.product_id, Number(row.quantity));
  }
  for (const row of roadRows) {
    const city = cityAssets.get(row.city_id);
    if (city) city.ownedTiles += Number(row.tile_count);
  }

  const baseCities = [...cityAssets].map(([cityId, city]) => ({
    cityId,
    cityName: city.cityName,
    companyValue: roundCurrency(city.companyValue),
    inventoryValue: estimateInventoryValue(city.inventory, productCosts, marketPrices),
    ownedTiles: city.ownedTiles,
  }));
  const walletBalance = Number(walletRows[0]?.balance ?? 0);
  if (!Number.isFinite(walletBalance)) {
    throw new Error(`O saldo da carteira do jogador ${userId} não é válido.`);
  }
  const tangibleValue = baseCities.reduce(
    (total, city) => total + city.companyValue + city.inventoryValue,
    0,
  );
  const totalPatrimony = roundCurrency(tangibleValue + walletBalance);
  const hasValuedAssets = baseCities.some(
    (city) => city.companyValue + city.inventoryValue > 0,
  );
  const cashWeights = baseCities.map((city) => ({
    id: city.cityId,
    weight: hasValuedAssets
      ? Math.max(0, city.companyValue + city.inventoryValue)
      : city.ownedTiles,
  }));
  const cashAllocations = walletBalance === 0 || cashWeights.length === 0
    ? new Map<string, number>()
    : allocateCurrencyByWeight(Math.abs(walletBalance), cashWeights);
  const cities = baseCities.map((city) => {
    const cashAllocation = cashAllocations.get(city.cityId) ?? 0;
    const patrimony = roundCurrency(
      city.companyValue +
        city.inventoryValue +
        (walletBalance < 0 ? -cashAllocation : cashAllocation),
    );
    return {
      ...city,
      patrimony,
      percentage: totalPatrimony > 0 ? patrimony / totalPatrimony : 0,
    };
  });
  return {
    totalPatrimony: cities.length > 0 ? totalPatrimony : roundCurrency(walletBalance),
    companyValue: roundCurrency(baseCities.reduce((total, city) => total + city.companyValue, 0)),
    inventoryValue: roundCurrency(baseCities.reduce((total, city) => total + city.inventoryValue, 0)),
    walletBalance: roundCurrency(walletBalance),
    ownedTiles: baseCities.reduce((total, city) => total + city.ownedTiles, 0),
    cities,
  };
}

async function canPlayerVoteForMunicipalLaw(
  client: PoolClient,
  userId: string,
  cityId: string,
): Promise<boolean> {
  const { rows: ownerRows } = await client.query<{ user_id: string }>(
    `SELECT owner.user_id
     FROM (
       SELECT created_by AS user_id
       FROM all_buildings
       WHERE city_id = $1
       UNION
       SELECT created_by AS user_id
       FROM road_tiles
       WHERE city_id = $1
     ) owner
     WHERE NOT EXISTS (
       SELECT 1
       FROM municipality_accounts account
       WHERE account.account_id = owner.user_id
     )
     ORDER BY owner.user_id`,
    [cityId],
  );
  let cityTotalPatrimony = 0;
  let actorCityPatrimony = 0;
  for (const owner of ownerRows) {
    const property = await getPlayerPropertySnapshot(client, owner.user_id);
    const cityPatrimony = property.cities.find((city) => city.cityId === cityId)?.patrimony ?? 0;
    cityTotalPatrimony = roundCurrency(cityTotalPatrimony + cityPatrimony);
    if (owner.user_id === userId) actorCityPatrimony = cityPatrimony;
  }
  return canVoteForMunicipalLaw(actorCityPatrimony, cityTotalPatrimony);
}

async function getPlayerTotalPatrimonies(
  client: PoolClient,
  userIds: readonly string[],
): Promise<Map<string, number>> {
  const uniqueUserIds = [...new Set(userIds)];
  const patrimonies = new Map(uniqueUserIds.map((userId) => [userId, 0]));
  if (uniqueUserIds.length === 0) return patrimonies;

  const { rows: buildingRows } = await client.query<{
    user_id: string;
    city_id: string;
    building_type: ResidenceType;
    stock: number;
    selected_stock_product_id: string | null;
    tool_stock: number;
    wood_stock: number;
    iron_stock: number;
    charcoal_stock: number;
    sugarcane_stock: number;
  }>(
    `SELECT created_by AS user_id, city_id, building_type, stock,
            selected_stock_product_id, tool_stock, wood_stock, iron_stock,
            charcoal_stock, sugarcane_stock
     FROM all_buildings
     WHERE created_by = ANY($1::text[]) AND city_id IS NOT NULL`,
    [uniqueUserIds],
  );
  const { rows: warehouseStockRows } = await client.query<{
    user_id: string;
    city_id: string;
    product_id: string;
    quantity: string;
  }>(
    `SELECT building.created_by AS user_id, building.city_id, stock.product_id,
            SUM(stock.quantity)::text AS quantity
     FROM warehouse_stock AS stock
     JOIN all_buildings AS building ON building.id = stock.building_id
     WHERE building.created_by = ANY($1::text[]) AND building.city_id IS NOT NULL
     GROUP BY building.created_by, building.city_id, stock.product_id`,
    [uniqueUserIds],
  );
  const { rows: inputStockRows } = await client.query<{
    user_id: string;
    city_id: string;
    product_id: string;
    quantity: string;
  }>(
    `SELECT building.created_by AS user_id, building.city_id, stock.product_id,
            SUM(stock.quantity)::text AS quantity
     FROM building_input_stock AS stock
     JOIN all_buildings AS building ON building.id = stock.building_id
     WHERE building.created_by = ANY($1::text[]) AND building.city_id IS NOT NULL
     GROUP BY building.created_by, building.city_id, stock.product_id`,
    [uniqueUserIds],
  );
  const { rows: costRows } = await client.query<{
    user_id: string;
    product_id: string;
    unit_cost: string;
  }>(
    `SELECT user_id, product_id, unit_cost::text
     FROM player_product_costs
     WHERE user_id = ANY($1::text[])`,
    [uniqueUserIds],
  );
  const { rows: marketPriceRows } = await client.query<{
    product_id: string;
    average_price: number;
  }>(
    `SELECT settings.product_id, AVG(settings.price)::float8 AS average_price
     FROM warehouse_product_settings AS settings
     JOIN all_buildings AS warehouse ON warehouse.id = settings.building_id
     WHERE warehouse.building_type IN ('warehouse', 'silo')
       AND warehouse.status = 'completed'
       AND settings.mode = 'sell'
       AND settings.price > 0
     GROUP BY settings.product_id`,
  );
  const { rows: walletRows } = await client.query<{ user_id: string; balance: string }>(
    `SELECT user_id, balance::text
     FROM player_wallets
     WHERE user_id = ANY($1::text[])`,
    [uniqueUserIds],
  );

  type CityAssets = { companyValue: number; inventory: Map<string, number> };
  const cityAssetsByUser = new Map<string, Map<string, CityAssets>>();
  const getCityAssets = (userId: string, cityId: string): CityAssets => {
    let cities = cityAssetsByUser.get(userId);
    if (!cities) {
      cities = new Map();
      cityAssetsByUser.set(userId, cities);
    }
    let city = cities.get(cityId);
    if (!city) {
      city = { companyValue: 0, inventory: new Map() };
      cities.set(cityId, city);
    }
    return city;
  };
  const productCostsByUser = new Map<string, Map<string, number>>();
  for (const row of costRows) {
    const productCosts = productCostsByUser.get(row.user_id) ?? new Map<string, number>();
    productCosts.set(row.product_id, Number(row.unit_cost));
    productCostsByUser.set(row.user_id, productCosts);
  }
  const marketPrices = new Map(
    marketPriceRows.map((row) => [row.product_id, Number(row.average_price)]),
  );
  const addInventory = (
    userId: string,
    cityId: string,
    productId: string | undefined,
    quantity: number,
  ) => {
    if (!productId || quantity <= 0) return;
    const inventory = getCityAssets(userId, cityId).inventory;
    inventory.set(productId, (inventory.get(productId) ?? 0) + quantity);
  };
  for (const building of buildingRows) {
    const city = getCityAssets(building.user_id, building.city_id);
    city.companyValue += estimateConstructionMaterialValue(
      RESIDENCES[building.building_type].cost,
      productCostsByUser.get(building.user_id) ?? new Map(),
      marketPrices,
    );
    addInventory(
      building.user_id,
      building.city_id,
      getSelectedOutputProductId(
        building.building_type,
        building.selected_stock_product_id,
      ) ?? undefined,
      building.stock,
    );
    addInventory(building.user_id, building.city_id, 'tools', building.tool_stock);
    addInventory(building.user_id, building.city_id, 'wood', building.wood_stock);
    addInventory(building.user_id, building.city_id, 'iron', building.iron_stock);
    addInventory(building.user_id, building.city_id, 'charcoal', building.charcoal_stock);
    addInventory(building.user_id, building.city_id, 'sugarcane', building.sugarcane_stock);
  }
  for (const row of [...warehouseStockRows, ...inputStockRows]) {
    addInventory(row.user_id, row.city_id, row.product_id, Number(row.quantity));
  }
  const walletBalances = new Map(
    walletRows.map((row) => [row.user_id, Number(row.balance)]),
  );
  for (const userId of uniqueUserIds) {
    const cities = cityAssetsByUser.get(userId);
    const companyValue = [...(cities?.values() ?? [])].reduce(
      (total, city) => total + roundCurrency(city.companyValue),
      0,
    );
    const inventoryValue = [...(cities?.values() ?? [])].reduce(
      (total, city) => total + estimateInventoryValue(
        city.inventory,
        productCostsByUser.get(userId) ?? new Map(),
        marketPrices,
      ),
      0,
    );
    const walletBalance = walletBalances.get(userId) ?? 0;
    if (!Number.isFinite(walletBalance)) {
      throw new Error(`O saldo da carteira do jogador ${userId} não é válido.`);
    }
    patrimonies.set(userId, roundCurrency(companyValue + inventoryValue + walletBalance));
  }
  return patrimonies;
}

function getPlayerTotalPatrimony(
  patrimonies: ReadonlyMap<string, number>,
  userId: string,
): number {
  const patrimony = patrimonies.get(userId);
  if (patrimony === undefined) {
    throw new Error(`O patrimônio total do jogador ${userId} não foi calculado.`);
  }
  return patrimony;
}

async function getAnnualProfit(
  client: PoolClient,
  userId: string,
  year: number,
): Promise<number> {
  const { rows } = await client.query<{ profit: string }>(
    `SELECT COALESCE(SUM(parts.revenue - parts.expenses), 0)::text AS profit
     FROM (
       SELECT COALESCE(SUM(history.units_sold::bigint * history.sale_price), 0) AS revenue,
              COALESCE(SUM(history.product_expense), 0) AS expenses
       FROM commerce_history AS history
       JOIN all_buildings AS building ON building.id = history.building_id
       WHERE building.created_by = $1
         AND history.day >= $2::date
         AND history.day < ($2::date + INTERVAL '1 year')
       UNION ALL
       SELECT COALESCE(SUM(history.rent_revenue), 0), 0
       FROM residence_rent_history AS history
       JOIN all_buildings AS building ON building.id = history.building_id
       WHERE building.created_by = $1
         AND history.day >= $2::date
         AND history.day < ($2::date + INTERVAL '1 year')
       UNION ALL
       SELECT COALESCE(SUM(history.quantity::bigint * history.unit_price)
                   FILTER (WHERE seller.id IS NOT NULL), 0),
              COALESCE(SUM(history.quantity::bigint * history.unit_price)
                   FILTER (WHERE buyer.id IS NOT NULL), 0)
       FROM warehouse_trade_history AS history
       LEFT JOIN all_buildings AS buyer
         ON buyer.id = history.buyer_id AND buyer.created_by = $1
       LEFT JOIN all_buildings AS seller
         ON seller.id = history.seller_id AND seller.created_by = $1
       WHERE history.day >= $2::date
         AND history.day < ($2::date + INTERVAL '1 year')
         AND (buyer.id IS NOT NULL OR seller.id IS NOT NULL)
       UNION ALL
       SELECT 0, COALESCE(SUM(history.employee_expense), 0)
       FROM building_payroll_history AS history
       JOIN all_buildings AS building ON building.id = history.building_id
       WHERE building.created_by = $1
         AND history.day >= $2::date
         AND history.day < ($2::date + INTERVAL '1 year')
     ) AS parts`,
    [userId, `${year}-01-01`],
  );
  return roundCurrency(Number(rows[0]?.profit ?? 0));
}

interface AnnualTaxSettlementView {
  taxYear: number;
  capitalTax: number;
  territoryTax: number;
  profitTax: number;
  profitTaxRate: number;
  totalTax: number;
  cities: {
    cityId: string;
    cityName: string;
    capitalTax: number;
    territoryTax: number;
    profitTax: number;
    totalTax: number;
    allocationShare: number;
  }[];
}

async function getLatestAnnualTaxSettlement(
  client: PoolClient,
  userId: string,
): Promise<AnnualTaxSettlementView | null> {
  const { rows } = await client.query<{
    tax_year: number;
    capital_tax: string;
    territory_tax: string;
    profit_tax: string;
    profit_tax_rate: string;
    total_tax: string;
  }>(
    `SELECT tax_year, capital_tax::text, territory_tax::text, profit_tax::text,
            profit_tax_rate::text, total_tax::text
     FROM annual_tax_settlements
     WHERE user_id = $1
     ORDER BY tax_year DESC
     LIMIT 1`,
    [userId],
  );
  const settlement = rows[0];
  if (!settlement) return null;
  const { rows: cityRows } = await client.query<{
    city_id: string;
    city_name: string;
    capital_tax: string;
    territory_tax: string;
    profit_tax: string;
    total_tax: string;
    allocation_share: string;
  }>(
    `SELECT city_id, city_name, capital_tax::text, territory_tax::text,
            profit_tax::text, total_tax::text, allocation_share::text
     FROM city_annual_tax_payments
     WHERE user_id = $1 AND tax_year = $2
     ORDER BY city_name, city_id`,
    [userId, settlement.tax_year],
  );
  return {
    taxYear: settlement.tax_year,
    capitalTax: Number(settlement.capital_tax),
    territoryTax: Number(settlement.territory_tax),
    profitTax: Number(settlement.profit_tax),
    profitTaxRate: Number(settlement.profit_tax_rate),
    totalTax: Number(settlement.total_tax),
    cities: cityRows.map((city) => ({
      cityId: city.city_id,
      cityName: city.city_name,
      capitalTax: Number(city.capital_tax),
      territoryTax: Number(city.territory_tax),
      profitTax: Number(city.profit_tax),
      totalTax: Number(city.total_tax),
      allocationShare: Number(city.allocation_share),
    })),
  };
}

async function getMunicipalAccountingSummary(
  client: PoolClient,
  cityId: string,
  startDay: string,
  endDay: string,
  currentYear: number,
): Promise<AccountingMunicipalSummary> {
  const { rows: cityRows } = await client.query<{ name: string }>(
    'SELECT name FROM city_assemblies WHERE id = $1',
    [cityId],
  );
  const cityName = cityRows[0]?.name;
  if (!cityName) throw new Error(`A cidade ${cityId} não foi encontrada para o resumo municipal.`);

  const { rows: financeRows } = await client.query<{
    record_count: number;
    salary_tax_income: string;
    production_incentive_expense: string;
    food_restriction_expense: string;
    income_supplement_expense: string;
    study_incentive_expense: string;
    subsidized_books_expense: string;
    law_proposal_expense: string;
  }>(
    `SELECT COUNT(*)::int AS record_count,
            COALESCE(SUM(salary_tax_income), 0)::text AS salary_tax_income,
            COALESCE(SUM(production_incentive_expense), 0)::text
              AS production_incentive_expense,
            COALESCE(SUM(food_restriction_expense), 0)::text AS food_restriction_expense,
            COALESCE(SUM(income_supplement_expense), 0)::text AS income_supplement_expense,
            COALESCE(SUM(study_incentive_expense), 0)::text AS study_incentive_expense,
            COALESCE(SUM(subsidized_books_expense), 0)::text AS subsidized_books_expense,
            COALESCE(SUM(law_proposal_expense), 0)::text AS law_proposal_expense
     FROM municipal_law_finance_history
     WHERE city_id = $1 AND day BETWEEN $2::date AND $3::date`,
    [cityId, startDay, endDay],
  );
  const financeRow = financeRows[0];
  if (!financeRow) throw new Error(`O histórico financeiro da cidade ${cityId} não foi calculado.`);
  const lawFinance = {
    startDay,
    endDay,
    hasHistory: financeRow.record_count > 0,
    salaryTaxIncome: Number(financeRow.salary_tax_income),
    productionIncentiveExpense: Number(financeRow.production_incentive_expense),
    foodRestrictionExpense: Number(financeRow.food_restriction_expense),
    incomeSupplementExpense: Number(financeRow.income_supplement_expense),
    studyIncentiveExpense: Number(financeRow.study_incentive_expense),
    subsidizedBooksExpense: Number(financeRow.subsidized_books_expense),
    lawProposalExpense: Number(financeRow.law_proposal_expense),
    net: roundCurrency(
      Number(financeRow.salary_tax_income) -
        Number(financeRow.production_incentive_expense) -
        Number(financeRow.food_restriction_expense) -
        Number(financeRow.income_supplement_expense) -
        Number(financeRow.study_incentive_expense) -
        Number(financeRow.subsidized_books_expense) -
        Number(financeRow.law_proposal_expense),
    ),
  };

  const { rows: receiptRows } = await client.query<{
    user_id: string;
    tax_year: number;
    patrimony: string;
    allocation_share: string;
    capital_tax: string;
    territory_tax: string;
    profit_tax: string;
    total_tax: string;
  }>(
    `SELECT user_id, tax_year, patrimony::text, allocation_share::text,
            capital_tax::text, territory_tax::text, profit_tax::text, total_tax::text
     FROM city_annual_tax_payments
     WHERE city_id = $1
       AND total_tax > 0
       AND tax_year = (
         SELECT MAX(tax_year)
         FROM city_annual_tax_payments
         WHERE city_id = $1 AND total_tax > 0
       )
     ORDER BY total_tax DESC, user_id`,
    [cityId],
  );
  let latestTaxReceipts: AccountingMunicipalSummary['latestTaxReceipts'] = null;
  if (receiptRows.length > 0) {
    const payerNames = await getAccountDisplayNames(receiptRows.map((row) => row.user_id));
    latestTaxReceipts = {
      taxYear: receiptRows[0].tax_year,
      capitalTax: roundCurrency(
        receiptRows.reduce((total, row) => total + Number(row.capital_tax), 0),
      ),
      territoryTax: roundCurrency(
        receiptRows.reduce((total, row) => total + Number(row.territory_tax), 0),
      ),
      profitTax: roundCurrency(
        receiptRows.reduce((total, row) => total + Number(row.profit_tax), 0),
      ),
      totalTax: roundCurrency(
        receiptRows.reduce((total, row) => total + Number(row.total_tax), 0),
      ),
      payers: receiptRows.map((row) => {
        const name = payerNames.get(row.user_id);
        return {
          payerId: row.user_id,
          payerName: name && name !== 'Jogador'
            ? name
            : `Jogador ${row.user_id.slice(0, 8)}`,
          patrimony: Number(row.patrimony),
          allocationShare: Number(row.allocation_share),
          capitalTax: Number(row.capital_tax),
          territoryTax: Number(row.territory_tax),
          profitTax: Number(row.profit_tax),
          totalTax: Number(row.total_tax),
        };
      }),
    };
  }

  const { rows: ownerRows } = await client.query<{ user_id: string }>(
    `SELECT owner.user_id
     FROM (
       SELECT created_by AS user_id FROM all_buildings WHERE city_id = $1
       UNION
       SELECT created_by AS user_id FROM road_tiles WHERE city_id = $1
     ) owner
     WHERE NOT EXISTS (
       SELECT 1 FROM municipality_accounts account WHERE account.account_id = owner.user_id
     )
     ORDER BY owner.user_id`,
    [cityId],
  );
  const nextYearTaxForecast: AccountingMunicipalSummary['nextYearTaxForecast'] = {
    taxYear: currentYear + 1,
    capitalTax: 0,
    territoryTax: 0,
    profitTax: 0,
    totalTax: 0,
    payerCount: 0,
  };
  for (const { user_id: userId } of ownerRows) {
    const property = await getPlayerPropertySnapshot(client, userId);
    if (!property.cities.some((city) => city.cityId === cityId)) continue;
    const taxes = calculateAnnualTaxes({
      walletBalance: property.walletBalance,
      ownedTiles: property.ownedTiles,
      previousYearProfit: await getAnnualProfit(client, userId, currentYear),
    });
    const positivePatrimonyExists = property.cities.some((city) => city.patrimony > 0);
    const allocationTargets = property.cities.map((city) => ({
      id: city.cityId,
      weight: positivePatrimonyExists ? Math.max(0, city.patrimony) : city.ownedTiles,
    }));
    const totalWeight = allocationTargets.reduce((total, target) => total + target.weight, 0);
    if (totalWeight <= 0) {
      throw new Error(`Não há base para prever o rateio de impostos do jogador ${userId}.`);
    }
    const capitalTax = allocateCurrencyByWeight(taxes.capitalTax, allocationTargets).get(cityId) ?? 0;
    const baseTerritoryTax =
      allocateCurrencyByWeight(taxes.territoryTax, allocationTargets).get(cityId) ?? 0;
    const { rows: lawRows } = await client.query<{ municipal_laws: unknown }>(
      'SELECT municipal_laws FROM city_assemblies WHERE id = $1',
      [cityId],
    );
    const law = parseMunicipalLaws(lawRows[0]?.municipal_laws, demandBasicByProduct);
    if (!law) throw new Error(`As leis municipais de ${cityId} são inválidas.`);
    const territoryAdjustment = applyMunicipalTerritorialLaw(baseTerritoryTax, law);
    const territoryTax = territoryAdjustment.adjustedTerritoryTax;
    const profitTax = allocateCurrencyByWeight(taxes.profitTax, allocationTargets).get(cityId) ?? 0;
    nextYearTaxForecast.capitalTax = roundCurrency(nextYearTaxForecast.capitalTax + capitalTax);
    nextYearTaxForecast.territoryTax = roundCurrency(
      nextYearTaxForecast.territoryTax + territoryTax,
    );
    nextYearTaxForecast.profitTax = roundCurrency(nextYearTaxForecast.profitTax + profitTax);
    if (capitalTax + territoryTax + profitTax > 0) nextYearTaxForecast.payerCount += 1;
  }
  nextYearTaxForecast.totalTax = roundCurrency(
    nextYearTaxForecast.capitalTax +
      nextYearTaxForecast.territoryTax +
      nextYearTaxForecast.profitTax,
  );

  return {
    cityId,
    cityName,
    lawFinance,
    latestTaxReceipts,
    nextYearTaxForecast,
  };
}

async function ensureMunicipalityAccounts(): Promise<void> {
  const { rows: missingCities } = await pool.query<{ has_missing_accounts: boolean }>(
    `SELECT EXISTS (
       SELECT 1
       FROM city_assemblies city
       LEFT JOIN municipality_accounts account ON account.city_id = city.id
       WHERE account.city_id IS NULL
     ) AS has_missing_accounts`,
  );
  if (!missingCities[0]?.has_missing_accounts) return;

  const masterEmail = process.env.MASTER_EMAIL?.trim().toLowerCase();
  if (!masterEmail) throw new Error('MASTER_EMAIL não foi configurada para migrar as prefeituras.');
  const { rows: masterRows } = await authPool.query<{ id: string }>(
    `SELECT id::text AS id
     FROM "user"
     WHERE lower(email) = $1
     LIMIT 1`,
    [masterEmail],
  );
  const masterUserId = masterRows[0]?.id;
  if (!masterUserId) {
    throw new Error('A conta Master não foi encontrada para migrar as prefeituras.');
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
    await client.query(
      `INSERT INTO municipality_accounts
         (city_id, account_id, mayor_user_id, mandate_start_year, created_game_year)
       SELECT city.id, 'municipality:' || city.id::text, $1, 1100, 1100
       FROM city_assemblies city
       ON CONFLICT (city_id) DO NOTHING`,
      [masterUserId],
    );
    await client.query(
      `INSERT INTO player_wallets (user_id, balance)
       SELECT account.account_id, city.treasury_balance
       FROM municipality_accounts account
       JOIN city_assemblies city ON city.id = account.city_id
       ON CONFLICT (user_id) DO NOTHING`,
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch((rollbackError: unknown) => {
      console.error('Não foi possível reverter a migração das contas municipais:', rollbackError);
    });
    throw error;
  } finally {
    client.release();
  }
}

async function advanceMunicipalLawProposalsThroughCurrentYear(): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
    const { rows: worldRows } = await client.query<{
      current_year: number;
      current_day: string;
    }>(
      `SELECT EXTRACT(YEAR FROM world_time AT TIME ZONE 'UTC')::int AS current_year,
              to_char(world_time AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS current_day
       FROM world_state WHERE id = 1 FOR UPDATE`,
    );
    const currentYear = worldRows[0]?.current_year;
    const currentDay = worldRows[0]?.current_day;
    if (currentYear === undefined) throw new Error('O relógio global não está inicializado.');
    if (currentDay === undefined) throw new Error('O dia do relógio global não está inicializado.');
    const { rows: proposals } = await client.query<{
      id: string;
      city_id: string;
      proposed_laws: unknown;
      end_year: number;
      local_festival_activation: boolean;
    }>(
      `SELECT id, city_id, proposed_laws, end_year, local_festival_activation
       FROM municipal_law_proposals
       WHERE status = 'voting' AND end_year <= $1
       FOR UPDATE`,
      [currentYear],
    );
    for (const proposal of proposals) {
      const { rows: voteRows } = await client.query<{
        position: 'favor' | 'oppose';
        vote_weight: number;
      }>(
        `SELECT position, vote_weight
         FROM municipal_law_votes
         WHERE proposal_id = $1`,
        [proposal.id],
      );
      let favorableVotes = 0;
      let opposingVotes = 0;
      for (const vote of voteRows) {
        if (vote.position === 'favor') favorableVotes += vote.vote_weight;
        else opposingVotes += vote.vote_weight;
      }
      const approved = isMunicipalLawProposalApproved(favorableVotes, opposingVotes);
      if (approved) {
        const proposedLaws = parseMunicipalLaws(proposal.proposed_laws, demandBasicByProduct);
        if (!proposedLaws) throw new Error(`A proposta municipal ${proposal.id} contém leis inválidas.`);
        const { rows: currentLawRows } = await client.query<{ municipal_laws: unknown }>(
          'SELECT municipal_laws FROM city_assemblies WHERE id = $1 FOR UPDATE',
          [proposal.city_id],
        );
        const currentLaws = parseMunicipalLaws(
          currentLawRows[0]?.municipal_laws,
          demandBasicByProduct,
        );
        if (!currentLaws) {
          throw new Error(`As leis municipais de ${proposal.city_id} são inválidas.`);
        }
        const effectiveCurrentLaws = expireMunicipalLaws(
          currentLaws,
          currentYear,
          currentDay,
        );
        if (
          !proposal.local_festival_activation &&
          !effectiveCurrentLaws.localFestival.active
        ) {
          proposedLaws.localFestival = effectiveCurrentLaws.localFestival;
        }
        const laws = prepareMunicipalLawPromulgation(
          effectiveCurrentLaws,
          proposedLaws,
          currentYear,
          currentDay,
        );
        await client.query(
          `UPDATE city_assemblies
           SET municipal_laws = $1::jsonb
           WHERE id = $2`,
          [JSON.stringify(laws), proposal.city_id],
        );
      }
      await client.query(
        `UPDATE municipal_law_proposals
         SET status = $2, approved = $3, resolved_year = $4,
             resolved_at = clock_timestamp()
         WHERE id = $1`,
        [proposal.id, approved ? 'approved' : 'rejected', approved, currentYear],
      );
    }
    const { rows: cityLawRows } = await client.query<{
      id: string;
      municipal_laws: unknown;
    }>('SELECT id, municipal_laws FROM city_assemblies FOR UPDATE');
    for (const city of cityLawRows) {
      const laws = parseMunicipalLaws(city.municipal_laws, demandBasicByProduct);
      if (!laws) throw new Error(`As leis municipais de ${city.id} são inválidas.`);
      const updatedLaws = expireMunicipalTerritorialLaws(laws, currentYear);
      if (JSON.stringify(laws) === JSON.stringify(updatedLaws)) continue;
      await client.query(
        'UPDATE city_assemblies SET municipal_laws = $1::jsonb WHERE id = $2',
        [JSON.stringify(updatedLaws), city.id],
      );
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch((rollbackError: unknown) => {
      console.error('Não foi possível reverter o processamento das leis municipais:', rollbackError);
    });
    throw error;
  } finally {
    client.release();
  }
}

async function advanceMunicipalMandatesThroughCurrentYear(): Promise<void> {
  await advanceMunicipalLawProposalsThroughCurrentYear();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
    const { rows: worldRows } = await client.query<{ current_year: number }>(
      `SELECT EXTRACT(YEAR FROM world_time AT TIME ZONE 'UTC')::int AS current_year
       FROM world_state
       WHERE id = 1
       FOR UPDATE`,
    );
    const currentYear = worldRows[0]?.current_year;
    if (currentYear === undefined) throw new Error('O relógio global não está inicializado.');
    if (mayoralElectionProcessedYear !== null && currentYear <= mayoralElectionProcessedYear) {
      await client.query('COMMIT');
      return;
    }

    const targetMandateStart = getMunicipalMandateStartYear(currentYear);
    const { rows: accounts } = await client.query<{
      city_id: string;
      mayor_user_id: string;
      mandate_start_year: number;
    }>(
      `SELECT city_id, mayor_user_id, mandate_start_year
       FROM municipality_accounts
       FOR UPDATE`,
    );
    for (const account of accounts) {
      let mandateStartYear = account.mandate_start_year;
      let mayorUserId = account.mayor_user_id;
      while (mandateStartYear < targetMandateStart) {
        const { rows: candidateRows } = await client.query<{
          candidate_user_id: string;
          votes: number;
          registered_order: string;
        }>(
          `SELECT candidate.candidate_user_id,
                  COUNT(vote.voter_user_id)::int AS votes,
                  candidate.registered_order::text AS registered_order
           FROM municipal_candidates candidate
           LEFT JOIN municipal_votes vote
             ON vote.city_id = candidate.city_id
            AND vote.mandate_start_year = candidate.mandate_start_year
            AND vote.candidate_id = candidate.id
           WHERE candidate.city_id = $1
             AND candidate.mandate_start_year = $2
           GROUP BY candidate.id, candidate.candidate_user_id, candidate.registered_order
          `,
          [account.city_id, mandateStartYear],
        );
        const winner = selectMunicipalElectionWinner(
          candidateRows.map((candidate) => ({
            candidateUserId: candidate.candidate_user_id,
            votes: candidate.votes,
            registeredOrder: candidate.registered_order,
          })),
        );
        if (winner) mayorUserId = winner.candidateUserId;
        mandateStartYear += 4;
      }
      if (mandateStartYear !== account.mandate_start_year) {
        await client.query(
          `UPDATE municipality_accounts
           SET mayor_user_id = $2, mandate_start_year = $3
           WHERE city_id = $1`,
          [account.city_id, mayorUserId, mandateStartYear],
        );
      }
    }
    await client.query('COMMIT');
    mayoralElectionProcessedYear = currentYear;
  } catch (error) {
    await client.query('ROLLBACK').catch((rollbackError: unknown) => {
      console.error('Não foi possível reverter a transição dos mandatos municipais:', rollbackError);
    });
    throw error;
  } finally {
    client.release();
  }
}

async function settleAnnualTaxesThroughYear(currentYear: number): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
    const { rows: stateRows } = await client.query<{ last_annual_tax_year: number | null }>(
      `SELECT last_annual_tax_year
       FROM world_state
       WHERE id = 1
       FOR UPDATE`,
    );
    if (!stateRows[0]) throw new Error('O estado do relógio global não foi encontrado.');
    let settledThrough = stateRows[0].last_annual_tax_year;
    if (settledThrough === null) {
      await client.query(
        'UPDATE world_state SET last_annual_tax_year = $1 WHERE id = 1',
        [currentYear],
      );
      await client.query('COMMIT');
      return;
    }
    if (currentYear <= settledThrough) {
      await client.query('COMMIT');
      return;
    }

    const { rows: ownerRows } = await client.query<{ user_id: string }>(
      `SELECT owner.user_id
       FROM (
         SELECT created_by AS user_id FROM all_buildings
         UNION
         SELECT created_by AS user_id FROM road_tiles
       ) owner
       WHERE NOT EXISTS (
         SELECT 1 FROM municipality_accounts account
         WHERE account.account_id = owner.user_id
       )
       ORDER BY user_id`,
    );
    for (let taxYear = settledThrough + 1; taxYear <= currentYear; taxYear += 1) {
      for (const { user_id: userId } of ownerRows) {
        const { rows: walletRows } = await client.query<{ user_id: string }>(
          `SELECT user_id FROM player_wallets WHERE user_id = $1 FOR UPDATE`,
          [userId],
        );
        if (!walletRows[0]) {
          throw new Error(`A carteira do jogador ${userId} não foi encontrada para a cobrança anual.`);
        }
        const property = await getPlayerPropertySnapshot(client, userId, true);
        const preferredCity = selectPreferredCity(property.cities);
        await client.query(
          `UPDATE player_wallets
           SET preferred_city_id = $2, preferred_city_updated_year = $3
           WHERE user_id = $1`,
          [userId, preferredCity?.cityId ?? null, taxYear],
        );
        if (property.cities.length === 0) continue;

        const previousYearProfit = await getAnnualProfit(client, userId, taxYear - 1);
        const taxes = calculateAnnualTaxes({
          walletBalance: property.walletBalance,
          ownedTiles: property.ownedTiles,
          previousYearProfit,
        });
        const positivePatrimonyExists = property.cities.some((city) => city.patrimony > 0);
        const allocationTargets = property.cities.map((city) => ({
          id: city.cityId,
          weight: positivePatrimonyExists ? Math.max(0, city.patrimony) : city.ownedTiles,
        }));
        const totalWeight = allocationTargets.reduce((total, target) => total + target.weight, 0);
        if (totalWeight <= 0) {
          throw new Error(`Não há base para ratear os impostos do jogador ${userId}.`);
        }
        const capitalAllocations = allocateCurrencyByWeight(taxes.capitalTax, allocationTargets);
        const baseTerritoryAllocations = allocateCurrencyByWeight(
          taxes.territoryTax,
          allocationTargets,
        );
        const territoryAllocations = new Map<string, number>();
        for (const city of property.cities) {
          const { rows: lawRows } = await client.query<{ municipal_laws: unknown }>(
            'SELECT municipal_laws FROM city_assemblies WHERE id = $1',
            [city.cityId],
          );
          const law = parseMunicipalLaws(lawRows[0]?.municipal_laws, demandBasicByProduct);
          if (!law) throw new Error(`As leis municipais de ${city.cityId} são inválidas.`);
          const baseTerritoryTax =
            baseTerritoryAllocations.get(city.cityId) ?? 0;
          territoryAllocations.set(
            city.cityId,
            applyMunicipalTerritorialLaw(baseTerritoryTax, law).adjustedTerritoryTax,
          );
        }
        const adjustedTerritoryTax = roundCurrency(
          [...territoryAllocations.values()].reduce((total, amount) => total + amount, 0),
        );
        taxes.territoryTax = adjustedTerritoryTax;
        taxes.totalTax = roundCurrency(
          taxes.capitalTax + adjustedTerritoryTax + taxes.profitTax,
        );
        const profitAllocations = allocateCurrencyByWeight(taxes.profitTax, allocationTargets);
        const { rows: insertedSettlements } = await client.query<{ user_id: string }>(
          `INSERT INTO annual_tax_settlements
             (user_id, tax_year, taxable_capital, owned_tiles, previous_year_profit,
              capital_tax, territory_tax, profit_tax, profit_tax_rate, total_tax)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
           ON CONFLICT (user_id, tax_year) DO NOTHING
           RETURNING user_id`,
          [
            userId,
            taxYear,
            Math.max(0, property.walletBalance),
            property.ownedTiles,
            previousYearProfit,
            taxes.capitalTax,
            taxes.territoryTax,
            taxes.profitTax,
            taxes.profitTaxRate,
            taxes.totalTax,
          ],
        );
        if (!insertedSettlements[0]) continue;

        for (const city of property.cities) {
          const capitalTax = capitalAllocations.get(city.cityId) ?? 0;
          const territoryTax = territoryAllocations.get(city.cityId) ?? 0;
          const profitTax = profitAllocations.get(city.cityId) ?? 0;
          const cityTotalTax = roundCurrency(capitalTax + territoryTax + profitTax);
          const allocationShare =
            (allocationTargets.find((target) => target.id === city.cityId)?.weight ?? 0) /
            totalWeight;
          await client.query(
            `INSERT INTO city_annual_tax_payments
               (user_id, tax_year, city_id, city_name, patrimony, allocation_share,
                capital_tax, territory_tax, profit_tax, total_tax)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
            [
              userId,
              taxYear,
              city.cityId,
              city.cityName,
              city.patrimony,
              allocationShare,
              capitalTax,
              territoryTax,
              profitTax,
              cityTotalTax,
            ],
          );
          const { rowCount } = await client.query(
            `UPDATE city_assemblies
             SET treasury_balance = treasury_balance + $2::numeric
             WHERE id = $1`,
            [city.cityId, cityTotalTax],
          );
          if (rowCount !== 1) {
            throw new Error(`A cidade ${city.cityId} desapareceu durante a cobrança anual.`);
          }
          const { rowCount: walletRowCount } = await client.query(
            `UPDATE player_wallets
             SET balance = balance + $2::numeric
             WHERE user_id = (
               SELECT account_id FROM municipality_accounts WHERE city_id = $1
             )`,
            [city.cityId, cityTotalTax],
          );
          if (walletRowCount !== 1) {
            throw new Error(`A carteira municipal de ${city.cityId} não foi encontrada.`);
          }
        }
        const { rowCount } = await client.query(
          `UPDATE player_wallets
           SET balance = balance - $2::numeric
           WHERE user_id = $1`,
          [userId, taxes.totalTax],
        );
        if (rowCount !== 1) {
          throw new Error(`A carteira do jogador ${userId} desapareceu durante a cobrança anual.`);
        }
      }
      settledThrough = taxYear;
      await client.query(
        'UPDATE world_state SET last_annual_tax_year = $1 WHERE id = 1',
        [settledThrough],
      );
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch((rollbackError: unknown) => {
      console.error('Não foi possível reverter a cobrança anual de impostos:', rollbackError);
    });
    throw error;
  } finally {
    client.release();
  }
}

async function initializePreferredCities(): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
    const { rows: worldRows } = await client.query<{ current_year: number }>(
      `SELECT EXTRACT(YEAR FROM world_time AT TIME ZONE 'UTC')::int AS current_year
       FROM world_state
       WHERE id = 1
       FOR UPDATE`,
    );
    const currentYear = worldRows[0]?.current_year;
    if (currentYear === undefined) throw new Error('O relógio global não está inicializado.');
    const { rows: walletRows } = await client.query<{ user_id: string }>(
      `SELECT wallet.user_id
       FROM player_wallets wallet
       WHERE wallet.preferred_city_updated_year IS NULL
         AND NOT EXISTS (
           SELECT 1 FROM municipality_accounts account
           WHERE account.account_id = wallet.user_id
         )
       ORDER BY wallet.user_id`,
    );
    for (const { user_id: userId } of walletRows) {
      const property = await getPlayerPropertySnapshot(client, userId);
      const preferredCity = selectPreferredCity(property.cities);
      await client.query(
        `UPDATE player_wallets
         SET preferred_city_id = $2, preferred_city_updated_year = $3
         WHERE user_id = $1 AND preferred_city_updated_year IS NULL`,
        [userId, preferredCity?.cityId ?? null, currentYear],
      );
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch((rollbackError: unknown) => {
      console.error('Não foi possível reverter a inicialização das cidades preferenciais:', rollbackError);
    });
    throw error;
  } finally {
    client.release();
  }
}

async function getCurrentWorldDay(client: PoolClient): Promise<string> {
  const { rows } = await client.query<{ day: string }>(
    `SELECT to_char(world_time AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day
     FROM world_state WHERE id = 1`,
  );
  if (!rows[0]) throw new Error('O relógio do mundo não está disponível para registrar o investimento.');
  return rows[0].day;
}

async function enforceCityRentCeilings(client: PoolClient): Promise<number> {
  const { rows: cityRows } = await client.query<{ id: string; population: number }>(
    `SELECT city.id, COALESCE(SUM(building.occupants), 0)::int AS population
     FROM city_assemblies AS city
     LEFT JOIN all_buildings AS building ON building.city_id = city.id
     GROUP BY city.id`,
  );
  const populationByCity = new Map(cityRows.map((city) => [city.id, city.population]));
  const rentLimitedCityIds = cityRows
    .filter((city) => getMaxRentForCityPopulation(city.population) < MAX_RENT)
    .map((city) => city.id);
  if (rentLimitedCityIds.length === 0) return 0;

  const { rows: residenceRows } = await client.query<{
    id: string;
    city_id: string;
    rent: number;
  }>(
    `SELECT id, city_id, rent::float8 AS rent
     FROM all_buildings
     WHERE building_type = ANY($1::text[]) AND city_id = ANY($2::uuid[])`,
    [RENT_CHARGING_RESIDENCE_TYPES, rentLimitedCityIds],
  );
  const updates = residenceRows.flatMap((residence) => {
    const population = populationByCity.get(residence.city_id);
    if (population === undefined) {
      throw new Error(`Não foi possível calcular a população da cidade ${residence.city_id}.`);
    }
    const rent = capRentForCityPopulation(residence.rent, population);
    return rent < residence.rent
      ? [{ id: residence.id, rent }]
      : [];
  });
  if (updates.length === 0) return 0;

  const { rowCount } = await client.query(
    `UPDATE all_buildings AS building
     SET rent = changes.rent
     FROM UNNEST($1::uuid[], $2::numeric[]) AS changes(id, rent)
     WHERE building.id = changes.id AND building.rent > changes.rent`,
    [updates.map((update) => update.id), updates.map((update) => update.rent)],
  );
  return rowCount ?? 0;
}

async function recordPlayerInvestment(
  client: PoolClient,
  userId: string,
  amount: number,
  category: 'construction' | 'stock_upgrade',
  day?: string,
): Promise<void> {
  const investmentDay = day ?? await getCurrentWorldDay(client);
  await client.query(
    `INSERT INTO player_investment_history (user_id, day, amount, category)
     VALUES ($1, $2::date, $3, $4)`,
    [userId, investmentDay, amount, category],
  );
}

async function returnConstructionMaterials(
  client: PoolClient,
  userId: string,
  demolishedBuilding: Pick<ResidentialBuildingRow, 'id' | 'building_type' | 'tile_x' | 'tile_y'>,
  cost: ResidenceCost,
): Promise<void> {
  const { rows: storageRows } = await client.query<{
    id: string;
    building_type: ResidenceType;
    tile_x: number;
    tile_y: number;
  }>(
    `SELECT id, building_type, tile_x, tile_y
     FROM all_buildings
     WHERE created_by = $1
       AND id <> $2
       AND active = TRUE
       AND status = 'completed'
       AND building_type IN ('warehouse', 'silo', 'galpao')
     FOR UPDATE`,
    [userId, demolishedBuilding.id],
  );
  const demolishedPosition = {
    type: demolishedBuilding.building_type,
    x: demolishedBuilding.tile_x,
    y: demolishedBuilding.tile_y,
  };
  const nearbyStorageRows = storageRows
    .filter((storage) =>
      isWithinLinkRadius(
        demolishedPosition,
        { type: storage.building_type, x: storage.tile_x, y: storage.tile_y },
      ),
    )
    .sort((first, second) => {
      const distanceDifference =
        getBuildingDistance(
          demolishedPosition,
          { type: first.building_type, x: first.tile_x, y: first.tile_y },
        ) -
        getBuildingDistance(
          demolishedPosition,
          { type: second.building_type, x: second.tile_x, y: second.tile_y },
        );
      if (distanceDifference !== 0) return distanceDifference;
      const firstPriority = isWarehouseExtension(first.building_type) ? 1 : 0;
      const secondPriority = isWarehouseExtension(second.building_type) ? 1 : 0;
      return firstPriority - secondPriority || first.id.localeCompare(second.id);
    });
  if (nearbyStorageRows.length === 0) return;

  const warehouseIds = nearbyStorageRows
    .filter((storage) => isStorageBuilding(storage.building_type))
    .map((storage) => storage.id);
  const galpaoIds = nearbyStorageRows
    .filter((storage) => isWarehouseExtension(storage.building_type))
    .map((storage) => storage.id);
  const materialProductIds = ['wood', 'stone', 'iron', 'steel'];
  const stockByStorageId = new Map<string, Record<string, number>>();
  const maximumStockByStorageId =
    new Map<string, Record<string, number | null>>();
  for (const storage of nearbyStorageRows) {
    stockByStorageId.set(storage.id, {});
    maximumStockByStorageId.set(
      storage.id,
      isStorageBuilding(storage.building_type)
        ? Object.fromEntries(materialProductIds.map((productId) => [productId, null]))
        : {},
    );
  }

  if (warehouseIds.length > 0) {
    const { rows: warehouseStocks } = await client.query<{
      building_id: string;
      product_id: string;
      quantity: number;
    }>(
      `SELECT building_id, product_id, quantity
       FROM warehouse_stock
       WHERE building_id = ANY($1::uuid[])
       FOR UPDATE`,
      [warehouseIds],
    );
    for (const stock of warehouseStocks) {
      stockByStorageId.get(stock.building_id)![stock.product_id] = stock.quantity;
    }
    const { rows: productSettings } = await client.query<{
      building_id: string;
      product_id: string;
      maximum_stock: number | null;
    }>(
      `SELECT building_id, product_id, maximum_stock
       FROM warehouse_product_settings
       WHERE building_id = ANY($1::uuid[])
         AND product_id = ANY($2::text[])
       FOR UPDATE`,
      [warehouseIds, materialProductIds],
    );
    for (const setting of productSettings) {
      maximumStockByStorageId.get(setting.building_id)![setting.product_id] =
        setting.maximum_stock;
    }
  }
  if (galpaoIds.length > 0) {
    const { rows: galpaoStocks } = await client.query<{
      building_id: string;
      product_id: string;
      quantity: number;
    }>(
      `SELECT building_id, product_id, quantity
       FROM building_input_stock
       WHERE building_id = ANY($1::uuid[])
       FOR UPDATE`,
      [galpaoIds],
    );
    for (const stock of galpaoStocks) {
      stockByStorageId.get(stock.building_id)![stock.product_id] = stock.quantity;
    }
  }

  const refundStorages: ConstructionMaterialRefundStorage[] = nearbyStorageRows.map(
    (storage) => ({
      buildingId: storage.id,
      type: storage.building_type,
      capacityM3: RESIDENCES[storage.building_type].storageCapacityM3 ?? 0,
      stock: stockByStorageId.get(storage.id) ?? {},
      maximumStock: maximumStockByStorageId.get(storage.id) ?? {},
    }),
  );
  const refunds = planConstructionMaterialRefunds(cost, refundStorages);
  for (const refund of refunds) {
    const storage = nearbyStorageRows.find((candidate) => candidate.id === refund.buildingId);
    if (!storage) throw new Error(`O estoque ${refund.buildingId} não foi encontrado.`);
    const maximumStock =
      maximumStockByStorageId.get(refund.buildingId)?.[refund.productId] ?? null;
    const { rowCount } = isWarehouseExtension(storage.building_type)
      ? await client.query(
          `INSERT INTO building_input_stock (building_id, product_id, quantity)
           SELECT $1, $2, $3
           WHERE $4::integer IS NULL OR $3::integer <= $4::integer
           ON CONFLICT (building_id, product_id) DO UPDATE
           SET quantity = building_input_stock.quantity + EXCLUDED.quantity
           WHERE $4::integer IS NULL
             OR building_input_stock.quantity + EXCLUDED.quantity <= $4::integer`,
          [refund.buildingId, refund.productId, refund.quantity, maximumStock],
        )
      : await client.query(
          `INSERT INTO warehouse_stock (building_id, product_id, quantity)
           SELECT $1, $2, $3
           WHERE $4::integer IS NULL OR $3::integer <= $4::integer
           ON CONFLICT (building_id, product_id) DO UPDATE
           SET quantity = warehouse_stock.quantity + EXCLUDED.quantity
           WHERE $4::integer IS NULL
             OR warehouse_stock.quantity + EXCLUDED.quantity <= $4::integer`,
          [refund.buildingId, refund.productId, refund.quantity, maximumStock],
        );
    if (rowCount !== 1) {
      throw new Error(`Não foi possível devolver ${refund.productId} ao estoque ${refund.buildingId}.`);
    }
  }
}

async function getCityAverageWage(client: PoolClient, cityId: string): Promise<number> {
  const { rows } = await client.query<{ average_wage: number }>(
    `SELECT COALESCE(
              (SELECT SUM(assignment.count * workplace.wage)
                        / NULLIF(SUM(assignment.count), 0)
               FROM job_assignments assignment
               JOIN all_buildings workplace ON workplace.id = assignment.workplace_id
               WHERE workplace.city_id = city.id),
              city.minimum_wage
            )::float8 AS average_wage
     FROM city_assemblies city
     WHERE city.id = $1`,
    [cityId],
  );
  if (!rows[0]) throw new Error(`A cidade ${cityId} não foi encontrada.`);
  return rows[0].average_wage;
}

async function getShopCompletionDefaults(
  client: PoolClient,
  building: {
    id: string;
    type: ResidenceType;
    cityId: string;
    tileX: number;
    tileY: number;
    selectedStockProductId: string | null;
  },
): Promise<{ desiredWorkers: number; wage: number; price: number }> {
  const definition = getResidenceDefinition(building.type);
  if (!definition || definition.kind !== 'shop') {
    throw new Error(`A construção ${building.id} não é uma loja válida.`);
  }
  const productId = getSelectedOutputProductId(
    definition.type,
    building.selectedStockProductId,
  );
  if (!productId) {
    throw new Error(`A loja ${building.id} não possui um produto de saída configurado.`);
  }

  const comparableShopTypes = SHOP_TYPES.filter(
    (shopType) => getSelectedOutputProductId(shopType, null) === productId,
  );
  const comparableShops = comparableShopTypes.map((shopType) => RESIDENCES[shopType]);
  const centerX = building.tileX + definition.width / 2;
  const centerY = building.tileY + definition.height / 2;
  const { rows } = await client.query<{
    nearby_average: number | null;
    city_average: number | null;
  }>(
    `SELECT
       (SELECT AVG(shop.price)::float8
        FROM all_buildings shop
        JOIN UNNEST($1::text[], $2::float8[], $3::float8[])
          AS comparable(building_type, width, height)
          ON comparable.building_type = shop.building_type
        WHERE shop.status = 'completed'
          AND POWER(shop.tile_x + comparable.width / 2 - $4::float8, 2)
            + POWER(shop.tile_y + comparable.height / 2 - $5::float8, 2) <= $6::float8
       ) AS nearby_average,
       (SELECT AVG(shop.price)::float8
        FROM all_buildings shop
        WHERE shop.status = 'completed'
          AND shop.city_id = $7
          AND shop.building_type = ANY($1::text[])
       ) AS city_average`,
    [
      comparableShopTypes,
      comparableShops.map((shop) => shop.width),
      comparableShops.map((shop) => shop.height),
      centerX,
      centerY,
      WORKER_SEARCH_RADIUS * WORKER_SEARCH_RADIUS,
      building.cityId,
    ],
  );
  return {
    desiredWorkers: getInitialDesiredWorkers(definition.type, 'completed'),
    wage: await getCityAverageWage(client, building.cityId),
    price: getInitialShopPrice(
      rows[0]?.nearby_average ?? null,
      rows[0]?.city_average ?? null,
    ),
  };
}

async function getStockCapacityUpgradeQuotes(
  client: PoolClient,
  building: ResidentialBuildingRow,
  userId: string,
): Promise<StockCapacityUpgradeQuote[]> {
  const definition = getResidenceDefinition(building.building_type);
  if (!definition) throw new Error(`Tipo de construção inválido: ${building.building_type}`);
  const productUnitCosts = await getEstimatedMaterialUnitCosts(client, userId);
  const averageWage = await getCityAverageWage(client, building.city_id);
  const expectedConstructionCost = getExpectedConstructionCost(
    definition,
    productUnitCosts,
    averageWage,
  );
  return getStockCapacitySlots(
    definition,
    building.selected_input_product_id,
    building.selected_stock_product_id,
  ).map(({ key }) => {
    const level = getStockLevel(building.stock_levels, key);
    const capacity = getStockCapacity(
      definition,
      key,
      building.stock_levels,
      building.selected_stock_product_id,
    );
    const nextLevel = level < 4 ? level + 1 : null;
    const previousCapacity = level > 1
      ? getStockCapacity(
          definition,
          key,
          { ...building.stock_levels, [key]: level - 1 },
          building.selected_stock_product_id,
        )
      : null;
    const currentStock = getStockQuantityForKey(building, key);
    return {
      key,
      level,
      capacity,
      currentStock,
      nextLevel,
      nextCapacity: nextLevel === null
        ? null
        : getStockCapacity(
            definition,
            key,
            { ...building.stock_levels, [key]: nextLevel },
            building.selected_stock_product_id,
          ),
      upgradeCost: nextLevel === null || expectedConstructionCost === null
        ? null
        : getStockUpgradeCost(expectedConstructionCost, nextLevel),
      previousCapacity,
      downgradeValue: level <= 1 || expectedConstructionCost === null
        ? null
        : getStockUpgradeCost(expectedConstructionCost, level),
      canDowngrade: previousCapacity !== null && currentStock <= previousCapacity,
    };
  });
}

async function applyDailySpoilage(client: PoolClient, day: string): Promise<boolean> {
  const perishableProducts = PRODUCTS.filter(
    (product): product is ProductDefinition & { shelfLifeDays: number } => product.shelfLifeDays !== null,
  );
  const shelfLifeByProduct = new Map(
    perishableProducts.map((product) => [product.id, product.shelfLifeDays]),
  );
  const perishableBuildingTypes = Object.entries(RESIDENCES)
    .filter(([_, definition]) => {
      return [
        definition.stockProductId,
        ...Object.keys(definition.selectableOutputProducts ?? {}),
      ].some((productId) => productId !== undefined && shelfLifeByProduct.has(productId));
    })
    .map(([type]) => type);
  let changed = false;
  const shopTypes = new Set<string>(SHOP_TYPES);
  const spoiledShopStocks: { id: string; quantity: number }[] = [];
  const spoiledInventoryStocks = new Map<
    string,
    { buildingId: string; productId: string; quantity: number }
  >();
  const stockKey = (buildingId: string, productId: string) => `${buildingId}\u0000${productId}`;
  const addSpoiledInventoryStock = (buildingId: string, productId: string, quantity: number) => {
    if (quantity <= 0) return;
    const key = stockKey(buildingId, productId);
    const existing = spoiledInventoryStocks.get(key);
    if (existing) {
      existing.quantity += quantity;
    } else {
      spoiledInventoryStocks.set(key, { buildingId, productId, quantity });
    }
  };
  const addDailyQuantity = (quantities: Map<string, number>, key: string, quantity: number) => {
    if (quantity <= 0) return;
    quantities.set(key, (quantities.get(key) ?? 0) + quantity);
  };
  const loadDailyInbound = async (buildingIds: readonly string[]) => {
    const quantities = new Map<string, number>();
    if (buildingIds.length === 0) return quantities;
    const { rows } = await client.query<{
      building_id: string;
      product_id: string;
      quantity: number;
    }>(
      `SELECT linked_id::text AS building_id, product_id, SUM(moved)::float8 AS quantity
       FROM warehouse_transport_log
       WHERE linked_id = ANY($1::uuid[]) AND day = $2::date
         AND direction = 'in' AND moved > 0
         AND product_id = ANY($3::text[])
       GROUP BY linked_id, product_id`,
      [buildingIds, day, perishableProducts.map((product) => product.id)],
    );
    for (const row of rows) {
      quantities.set(stockKey(row.building_id, row.product_id), row.quantity);
    }
    const { rows: marketRows } = await client.query<{
      building_id: string;
      product_id: string;
      quantity: number;
    }>(
      `SELECT destination_building_id::text AS building_id, product_id,
              SUM(quantity)::float8 AS quantity
       FROM export_import_trades
       WHERE destination_building_id = ANY($1::uuid[])
         AND (created_at AT TIME ZONE 'UTC')::date = $2::date
         AND product_id = ANY($3::text[])
       GROUP BY destination_building_id, product_id`,
      [buildingIds, day, perishableProducts.map((product) => product.id)],
    );
    for (const row of marketRows) {
      addDailyQuantity(quantities, stockKey(row.building_id, row.product_id), row.quantity);
    }
    return quantities;
  };
  const spoilMarketReservations = async (
    buildingId: string,
    productId: string,
    spoiledQuantity: number,
  ) => {
    const { rows } = await client.query<{
      offer_id: string;
      quantity: number;
      remaining_quantity: number;
    }>(
      `SELECT reservation.offer_id, reservation.quantity, offer.remaining_quantity
       FROM export_import_offer_reservations reservation
       JOIN export_import_offers offer ON offer.id = reservation.offer_id
       WHERE reservation.source_building_id = $1
         AND offer.product_id = $2
         AND offer.status = 'open' AND offer.remaining_quantity > 0
       ORDER BY offer.created_at, offer.id
       FOR UPDATE OF reservation, offer`,
      [buildingId, productId],
    );
    let remainingSpoilage = spoiledQuantity;
    for (const reservation of rows) {
      if (remainingSpoilage === 0) break;
      const lost = Math.min(reservation.quantity, remainingSpoilage);
      const remainingOfferQuantity = Math.max(0, reservation.remaining_quantity - lost);
      const { rowCount: deletedReservation } = await client.query(
        `DELETE FROM export_import_offer_reservations
         WHERE offer_id = $1 AND source_building_id = $2 AND quantity = $3`,
        [reservation.offer_id, buildingId, lost],
      );
      const { rowCount: updatedReservation } = deletedReservation === 0
        ? await client.query(
            `UPDATE export_import_offer_reservations
             SET quantity = quantity - $3
             WHERE offer_id = $1 AND source_building_id = $2 AND quantity > $3`,
            [reservation.offer_id, buildingId, lost],
          )
        : { rowCount: 1 };
      if (updatedReservation !== 1) {
        throw new Error(`A reserva da oferta ${reservation.offer_id} mudou durante a deterioração.`);
      }
      const { rowCount: offerUpdated } = await client.query(
        `UPDATE export_import_offers
         SET remaining_quantity = $2,
             status = CASE WHEN $2 = 0 THEN 'cancelled' ELSE status END
         WHERE id = $1 AND status = 'open' AND remaining_quantity >= $3`,
        [reservation.offer_id, remainingOfferQuantity, lost],
      );
      if (offerUpdated !== 1) {
        throw new Error(`A quantidade da oferta ${reservation.offer_id} mudou durante a deterioração.`);
      }
      if (remainingOfferQuantity === 0) {
        await client.query(
          'DELETE FROM export_import_offer_reservations WHERE offer_id = $1',
          [reservation.offer_id],
        );
      }
      remainingSpoilage -= lost;
    }
    if (remainingSpoilage > 0) {
      throw new Error(`Faltaram ${remainingSpoilage} unidades reservadas para contabilizar deterioração.`);
    }
  };

  const { rows: buildingStocks } = await client.query<{
    id: string;
    building_type: ResidenceType;
    selected_stock_product_id: string | null;
    stock: number;
    stock_levels: StockLevels;
  }>(
    `SELECT id, building_type, stock, selected_stock_product_id
     FROM all_buildings
     WHERE building_type = ANY($1::text[]) AND stock > 0
     FOR UPDATE`,
    [perishableBuildingTypes],
  );
  const buildingIds = buildingStocks.map((building) => building.id);
  const { rows: producedRows } = buildingIds.length > 0
    ? await client.query<{
        building_id: string;
        product_id: string | null;
        quantity: number;
      }>(
        `SELECT building_id::text AS building_id, product_id, SUM(produced)::float8 AS quantity
         FROM production_history
         WHERE building_id = ANY($1::uuid[]) AND day = $2::date
         GROUP BY building_id, product_id`,
        [buildingIds, day],
      )
    : { rows: [] };
  const sameDayProduction = new Map<string, number>();
  const buildingsById = new Map(buildingStocks.map((building) => [building.id, building]));
  for (const row of producedRows) {
    const building = buildingsById.get(row.building_id);
    const productId = building
      ? row.product_id ?? getSelectedOutputProductId(
          building.building_type,
          building.selected_stock_product_id,
        )
      : undefined;
    if (productId) {
      addDailyQuantity(sameDayProduction, stockKey(row.building_id, productId), row.quantity);
    }
  }
  const sameDayBuildingImports = await loadDailyInbound(buildingIds);
  for (const building of buildingStocks) {
    const productId = getSelectedOutputProductId(
      building.building_type,
      building.selected_stock_product_id,
    );
    const shelfLifeDays = productId ? shelfLifeByProduct.get(productId) : undefined;
    if (!productId || shelfLifeDays === undefined) continue;
    const key = stockKey(building.id, productId);
    const sameDayQuantity =
      (sameDayProduction.get(key) ?? 0) + (sameDayBuildingImports.get(key) ?? 0);
    const quantity = planDailySpoilage(
      building.stock,
      shelfLifeDays,
      Math.random,
      sameDayQuantity,
    );
    if (quantity === 0) continue;
    await client.query('UPDATE all_buildings SET stock = stock - $2 WHERE id = $1', [
      building.id,
      quantity,
    ]);
    if (shopTypes.has(building.building_type)) {
      spoiledShopStocks.push({ id: building.id, quantity });
    } else {
      addSpoiledInventoryStock(building.id, productId, quantity);
    }
    changed = true;
  }
  if (spoiledShopStocks.length > 0) {
    await client.query(
      `INSERT INTO commerce_history (building_id, day, units_lost, sale_price)
       SELECT spoiled.id, $3::date, spoiled.quantity, building.price
       FROM UNNEST($1::uuid[], $2::integer[]) AS spoiled(id, quantity)
       JOIN all_buildings building ON building.id = spoiled.id
       ON CONFLICT (building_id, day) DO UPDATE
       SET units_lost = commerce_history.units_lost + EXCLUDED.units_lost`,
      [
        spoiledShopStocks.map(({ id }) => id),
        spoiledShopStocks.map(({ quantity }) => quantity),
        day,
      ],
    );
  }

  const { rows: warehouseStocks } = await client.query<{
    building_id: string;
    product_id: string;
    quantity: number;
    reserved_quantity: number;
  }>(
    `SELECT stock.building_id, stock.product_id,
            stock.quantity::int AS quantity,
            COALESCE(reserved.quantity, 0)::int AS reserved_quantity
     FROM warehouse_stock stock
     LEFT JOIN LATERAL (
       SELECT COALESCE(SUM(reservation.quantity), 0)::int AS quantity
       FROM export_import_offer_reservations reservation
       JOIN export_import_offers offer
         ON offer.id = reservation.offer_id
        AND offer.status = 'open' AND offer.remaining_quantity > 0
       WHERE reservation.source_building_id = stock.building_id
         AND offer.product_id = stock.product_id
     ) reserved ON TRUE
     WHERE stock.quantity > 0 AND stock.product_id = ANY($1::text[])
     FOR UPDATE OF stock`,
    [perishableProducts.map((product) => product.id)],
  );
  const warehouseIds = [...new Set(warehouseStocks.map((stock) => stock.building_id))];
  const sameDayWarehouseImports = await loadDailyInbound(warehouseIds);
  if (warehouseIds.length > 0) {
    const { rows: collectedRows } = await client.query<{
      building_id: string;
      product_id: string;
      quantity: number;
    }>(
      `SELECT warehouse_id::text AS building_id, product_id, SUM(moved)::float8 AS quantity
       FROM warehouse_transport_log
       WHERE warehouse_id = ANY($1::uuid[]) AND day = $2::date
         AND direction = 'out' AND moved > 0
         AND product_id = ANY($3::text[])
       GROUP BY warehouse_id, product_id`,
      [warehouseIds, day, perishableProducts.map((product) => product.id)],
    );
    for (const row of collectedRows) {
      addDailyQuantity(
        sameDayWarehouseImports,
        stockKey(row.building_id, row.product_id),
        row.quantity,
      );
    }
    const { rows: tradedRows } = await client.query<{
      building_id: string;
      product_id: string;
      quantity: number;
    }>(
      `SELECT buyer_id::text AS building_id, product_id, SUM(quantity)::float8 AS quantity
       FROM warehouse_trade_history
       WHERE buyer_id = ANY($1::uuid[]) AND day = $2::date
         AND product_id = ANY($3::text[])
       GROUP BY buyer_id, product_id`,
      [warehouseIds, day, perishableProducts.map((product) => product.id)],
    );
    for (const row of tradedRows) {
      addDailyQuantity(
        sameDayWarehouseImports,
        stockKey(row.building_id, row.product_id),
        row.quantity,
      );
    }
  }
  for (const stock of warehouseStocks) {
    const shelfLifeDays = shelfLifeByProduct.get(stock.product_id);
    if (shelfLifeDays === undefined) continue;
    const quantity = planDailySpoilage(
      stock.quantity,
      shelfLifeDays,
      Math.random,
      sameDayWarehouseImports.get(stockKey(stock.building_id, stock.product_id)) ?? 0,
    );
    if (quantity === 0) continue;
    const reservedSpoilage = getReservedMarketSpoilage(
      stock.quantity,
      stock.reserved_quantity,
      quantity,
    );
    if (reservedSpoilage > 0) {
      await spoilMarketReservations(stock.building_id, stock.product_id, reservedSpoilage);
    }
    await client.query(
      'UPDATE warehouse_stock SET quantity = quantity - $3 WHERE building_id = $1 AND product_id = $2',
      [stock.building_id, stock.product_id, quantity],
    );
    addSpoiledInventoryStock(stock.building_id, stock.product_id, quantity);
    changed = true;
  }

  const { rows: sugarcaneStocks } = await client.query<{
    id: string;
    sugarcane_stock: number;
  }>(
    `SELECT id, sugarcane_stock
     FROM all_buildings
     WHERE sugarcane_stock > 0
     FOR UPDATE`,
  );
  const sameDaySugarcaneImports = await loadDailyInbound(
    sugarcaneStocks.map((building) => building.id),
  );
  const spoiledSugarcane = sugarcaneStocks.flatMap((building) => {
    const quantity = planDailySpoilage(
      building.sugarcane_stock,
      3,
      Math.random,
      sameDaySugarcaneImports.get(stockKey(building.id, 'sugarcane')) ?? 0,
    );
    return quantity > 0 ? [{ id: building.id, quantity }] : [];
  });
  if (spoiledSugarcane.length > 0) {
    await client.query(
      `UPDATE all_buildings building
       SET sugarcane_stock = building.sugarcane_stock - spoiled.quantity
       FROM UNNEST($1::uuid[], $2::integer[]) AS spoiled(id, quantity)
       WHERE building.id = spoiled.id`,
      [spoiledSugarcane.map(({ id }) => id), spoiledSugarcane.map(({ quantity }) => quantity)],
    );
    for (const stock of spoiledSugarcane) {
      addSpoiledInventoryStock(stock.id, 'sugarcane', stock.quantity);
    }
    changed = true;
  }
  const { rows: inputStocks } = await client.query<{
    building_id: string;
    product_id: string;
    quantity: number;
    reserved_quantity: number;
  }>(
    `SELECT stock.building_id, stock.product_id,
            stock.quantity::int AS quantity,
            COALESCE(reserved.quantity, 0)::int AS reserved_quantity
     FROM building_input_stock stock
     LEFT JOIN LATERAL (
       SELECT COALESCE(SUM(reservation.quantity), 0)::int AS quantity
       FROM export_import_offer_reservations reservation
       JOIN export_import_offers offer
         ON offer.id = reservation.offer_id
        AND offer.status = 'open' AND offer.remaining_quantity > 0
       WHERE reservation.source_building_id = stock.building_id
         AND offer.product_id = stock.product_id
     ) reserved ON TRUE
     WHERE stock.quantity > 0 AND stock.product_id = ANY($1::text[])
     FOR UPDATE OF stock`,
    [perishableProducts.map((product) => product.id)],
  );
  const sameDayInputImports = await loadDailyInbound(
    [...new Set(inputStocks.map((stock) => stock.building_id))],
  );
  const spoiledInputs: { building_id: string; product_id: string; spoiled: number }[] = [];
  for (const stock of inputStocks) {
    const shelfLifeDays = shelfLifeByProduct.get(stock.product_id);
    if (shelfLifeDays === undefined) continue;
    const quantity = planDailySpoilage(
      stock.quantity,
      shelfLifeDays,
      Math.random,
      sameDayInputImports.get(stockKey(stock.building_id, stock.product_id)) ?? 0,
    );
    if (quantity === 0) continue;
    const reservedSpoilage = getReservedMarketSpoilage(
      stock.quantity,
      stock.reserved_quantity,
      quantity,
    );
    if (reservedSpoilage > 0) {
      await spoilMarketReservations(stock.building_id, stock.product_id, reservedSpoilage);
    }
    spoiledInputs.push({
      building_id: stock.building_id,
      product_id: stock.product_id,
      spoiled: quantity,
    });
  }
  if (spoiledInputs.length > 0) {
    await client.query(
      `UPDATE building_input_stock stock
       SET quantity = stock.quantity - spoiled.spoiled
       FROM UNNEST($1::uuid[], $2::text[], $3::integer[])
         AS spoiled(building_id, product_id, spoiled)
       WHERE stock.building_id = spoiled.building_id
         AND stock.product_id = spoiled.product_id`,
      [
        spoiledInputs.map((stock) => stock.building_id),
        spoiledInputs.map((stock) => stock.product_id),
        spoiledInputs.map((stock) => stock.spoiled),
      ],
    );
    for (const stock of spoiledInputs) {
      addSpoiledInventoryStock(stock.building_id, stock.product_id, stock.spoiled);
    }
    changed = true;
  }
  if (spoiledInventoryStocks.size > 0) {
    const spoiledStocks = [...spoiledInventoryStocks.values()];
    await client.query(
      `INSERT INTO inventory_spoilage_history (building_id, product_id, day, units_lost)
       SELECT batch.building_id, batch.product_id, $1::date, batch.units_lost
       FROM UNNEST($2::uuid[], $3::text[], $4::integer[])
         AS batch(building_id, product_id, units_lost)
       ON CONFLICT (building_id, product_id, day) DO UPDATE
       SET units_lost = inventory_spoilage_history.units_lost + EXCLUDED.units_lost`,
      [
        day,
        spoiledStocks.map((stock) => stock.buildingId),
        spoiledStocks.map((stock) => stock.productId),
        spoiledStocks.map((stock) => stock.quantity),
      ],
    );
  }
  await client.query(
    `DELETE FROM inventory_spoilage_history
     WHERE day < $1::date - $2::integer`,
    [day, LEADERBOARD_HISTORY_DAYS - 1],
  );
  return changed;
}

const authenticatedUserIds = new WeakMap<express.Request, string>();
const authenticatedActorIds = new WeakMap<express.Request, string>();
const authenticatedMunicipalityCityIds = new WeakMap<express.Request, string>();
const websocketOwnerIds = new WeakMap<WebSocket, string>();
let mayoralElectionProcessedYear: number | null = null;
let mayoralElectionRetryAfter = 0;

function getWebSocketOwnerId(websocket: WebSocket): string | undefined {
  return websocketOwnerIds.get(websocket) ?? websocketUsers.get(websocket);
}

redis.on('error', (error) => console.error('Redis:', error));
subscriber.on('error', (error) => console.error('Redis subscriber:', error));
pool.on('error', (error) => console.error('PostgreSQL:', error));

async function getSnapshot() {
  const [clock, online] = await Promise.all([
    pool.query(
      `SELECT
         world_time + GREATEST(0, EXTRACT(EPOCH FROM (clock_timestamp() - last_real_at)))
           * time_scale * INTERVAL '1 second' AS world_time,
         time_scale,
         clock_timestamp() AS server_time
       FROM world_state
       WHERE id = 1`,
    ),
    (async () => {
      await redis.zRemRangeByScore(PRESENCE_KEY, '-inf', Date.now());
      return redis.zCard(PRESENCE_KEY);
    })(),
  ]);
  const row = clock.rows[0];
  if (!row) throw new Error('O relógio global ainda não foi inicializado.');

  return {
    worldTime: new Date(row.world_time).toISOString(),
    serverTime: new Date(row.server_time).toISOString(),
    timeScale: Number(row.time_scale),
    map: MAP,
    onlinePlayers: online,
  };
}

function broadcast(payload: string) {
  for (const client of clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payload);
      recordWebSocketMessage('snapshot', payload);
    }
  }
}

type WorldResidentialBuilding = Omit<ResidentialBuildingSummary, 'isOwnedByCurrentUser'> & {
  ownerId: string;
  syncHash?: string;
  desiredWorkers: number;
};
type LegacyWorldResidentialBuilding = ResidentialBuilding & { ownerId: string };
type FullWorldUpdate = {
  type: 'cities';
  revision?: number;
  cities: CityAssembly[];
  roads?: RoadTile[];
  buildings: (WorldResidentialBuilding | LegacyWorldResidentialBuilding)[];
};
type WorldPublication = {
  type: 'world_publication';
  full: {
    type: 'cities';
    revision?: number;
    cities: CityAssembly[];
    roads?: RoadTile[];
    buildings: WorldResidentialBuilding[];
  };
  delta: WorldDelta<WorldResidentialBuilding> | null;
};
type WorldSyncState = {
  revision: number;
  entities: WorldEntities<WorldResidentialBuilding>;
};

function createPlayerWorldUpdate(
  update: FullWorldUpdate,
  userId: string | undefined,
) {
  return {
    ...update,
    buildings: update.buildings.map((building) => createPlayerBuilding(building, userId)),
  };
}

function createPlayerBuilding(
  building: WorldResidentialBuilding,
  userId: string | undefined,
): ResidentialBuildingSummary;
function createPlayerBuilding(
  building: LegacyWorldResidentialBuilding,
  userId: string | undefined,
): ResidentialBuilding;
function createPlayerBuilding(
  building: WorldResidentialBuilding | LegacyWorldResidentialBuilding,
  userId: string | undefined,
): WorldBuilding;
function createPlayerBuilding(
  building: WorldResidentialBuilding | LegacyWorldResidentialBuilding,
  userId: string | undefined,
): WorldBuilding {
  const { ownerId, ...playerBuilding } = building;
  const isOwnedByCurrentUser = ownerId === userId;
  if ('dataLevel' in playerBuilding && playerBuilding.dataLevel === 'summary') {
    return {
      dataLevel: 'summary',
      id: playerBuilding.id,
      ownerName: playerBuilding.ownerName,
      isOwnedByCurrentUser,
      type: playerBuilding.type,
      active: playerBuilding.active,
      roadConnected: playerBuilding.roadConnected,
      buildingNumber: playerBuilding.buildingNumber,
      x: playerBuilding.x,
      y: playerBuilding.y,
      cityId: playerBuilding.cityId,
      status: playerBuilding.status,
      startedAt: playerBuilding.startedAt,
      completedAt: playerBuilding.completedAt,
    };
  }
  return { ...playerBuilding, isOwnedByCurrentUser };
}

function toWorldBuildingSummary(
  building: WorldResidentialBuilding | LegacyWorldResidentialBuilding,
): WorldResidentialBuilding {
  if ('syncHash' in building) return building;
  return {
    dataLevel: 'summary',
    id: building.id,
    ownerName: building.ownerName ?? 'Jogador',
    type: building.type,
    active: building.active,
    roadConnected: building.roadConnected,
    buildingNumber: building.buildingNumber ?? 1,
    x: building.x,
    y: building.y,
    cityId: building.cityId,
    status: building.status,
    startedAt: building.startedAt,
    completedAt: building.completedAt,
    ownerId: building.ownerId,
    desiredWorkers: building.desiredWorkers,
  };
}

function createPlayerWorldDelta(
  delta: WorldDelta<WorldResidentialBuilding>,
  userId: string | undefined,
): WorldDelta<ResidentialBuildingSummary> {
  return {
    type: 'world_delta',
    revision: delta.revision,
    ...(delta.cities ? { cities: delta.cities } : {}),
    ...(delta.roads ? { roads: delta.roads } : {}),
    ...(delta.buildings
      ? {
          buildings: {
            ...delta.buildings,
            upsert: delta.buildings.upsert.map((building) => createPlayerBuilding(building, userId)),
          },
        }
      : {}),
  };
}

function createCityScopedWorldDelta(
  delta: WorldDelta<WorldResidentialBuilding>,
  userId: string | undefined,
): WorldDelta<ResidentialBuildingSummary> {
  const playerDelta = createPlayerWorldDelta(delta, userId);
  return {
    ...playerDelta,
    buildings: { upsert: [], removed: [] },
  };
}

function createLegacyWorldDelta(
  delta: WorldDelta<WorldResidentialBuilding>,
  buildingsById: ReadonlyMap<string, LegacyWorldResidentialBuilding>,
  userId: string | undefined,
): WorldDelta<ResidentialBuilding> {
  const buildings = delta.buildings
    ? {
        upsert: delta.buildings.upsert.flatMap((building) => {
          const fullBuilding = buildingsById.get(building.id);
          if (!fullBuilding) return [];
          const { ownerId, ...playerBuilding } = fullBuilding;
          return [{ ...playerBuilding, isOwnedByCurrentUser: ownerId === userId }];
        }),
        removed: [
          ...delta.buildings.removed,
          ...delta.buildings.upsert
            .filter((building) => !buildingsById.has(building.id))
            .map((building) => building.id),
        ],
      }
    : undefined;
  return {
    type: 'world_delta',
    revision: delta.revision,
    ...(delta.cities ? { cities: delta.cities } : {}),
    ...(delta.roads ? { roads: delta.roads } : {}),
    ...(buildings ? { buildings } : {}),
  };
}

function isFullWorldUpdate(value: unknown): value is FullWorldUpdate {
  return (
    typeof value === 'object' &&
    value !== null &&
    'type' in value &&
    value.type === 'cities' &&
    'cities' in value &&
    Array.isArray(value.cities) &&
    (!('roads' in value) ||
      (Array.isArray(value.roads) && value.roads.every(isRoadTile))) &&
    'buildings' in value &&
    Array.isArray(value.buildings) &&
    value.buildings.every(
      (building) =>
        typeof building === 'object' &&
        building !== null &&
        'ownerId' in building &&
        typeof building.ownerId === 'string',
    )
  );
}

type RoadViewRequest = {
  type: 'road_view';
  requestId: number;
  position: RoadViewPosition | null;
  sinceRevision: number | null;
};

function isRoadViewRequest(value: unknown): value is RoadViewRequest {
  if (typeof value !== 'object' || value === null) return false;
  const request = value as Record<string, unknown>;
  if (
    request.type !== 'road_view' ||
    !Number.isSafeInteger(request.requestId) ||
    Number(request.requestId) < 1 ||
    (request.sinceRevision !== null &&
      (!Number.isSafeInteger(request.sinceRevision) || Number(request.sinceRevision) < 0))
  ) {
    return false;
  }
  if (request.position === null) return true;
  if (typeof request.position !== 'object' || request.position === null) return false;
  const position = request.position as Record<string, unknown>;
  return (
    typeof position.cityId === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      position.cityId,
    ) &&
    Number.isInteger(position.x) &&
    Number(position.x) >= 0 &&
    Number(position.x) < MAP.width &&
    Number.isInteger(position.y) &&
    Number(position.y) >= 0 &&
    Number(position.y) < MAP.height
  );
}

function isCityRoadUpdate(value: unknown): value is CityRoadUpdate {
  if (typeof value !== 'object' || value === null) return false;
  const update = value as Record<string, unknown>;
  if (
    update.type !== 'city_roads' ||
    typeof update.cityId !== 'string' ||
    typeof update.sync !== 'boolean' ||
    !Number.isSafeInteger(update.revision) ||
    Number(update.revision) < 0
  ) {
    return false;
  }
  if (update.full === true) {
    return Array.isArray(update.roads) && update.roads.every(
      (road) => isRoadTile(road) && road.cityId === update.cityId,
    );
  }
  return (
    update.full === false &&
    Number.isSafeInteger(update.baseRevision) &&
    Number(update.baseRevision) >= 0 &&
    Number(update.baseRevision) <= Number(update.revision) &&
    Array.isArray(update.upsert) &&
    update.upsert.every((road) => isRoadTile(road) && road.cityId === update.cityId) &&
    Array.isArray(update.removed) &&
    update.removed.every(
      (position) =>
        typeof position === 'object' &&
        position !== null &&
        'x' in position &&
        Number.isInteger(position.x) &&
        'y' in position &&
        Number.isInteger(position.y),
    )
  );
}

function createCityBuildingsSnapshot(
  cityId: string,
  revision: number,
  summaries: readonly WorldResidentialBuilding[],
  ownedBuildings: readonly LegacyWorldResidentialBuilding[],
  userId: string | undefined,
): CityBuildingsUpdate {
  const ownedById = new Map(ownedBuildings.map((building) => [building.id, building]));
  return {
    type: 'city_buildings',
    cityId,
    revision,
    full: true,
    buildings: summaries
      .filter((building) => building.cityId === cityId)
      .map((building) => {
        const ownedBuilding =
          building.ownerId === userId ? ownedById.get(building.id) : undefined;
        return createPlayerBuilding(ownedBuilding ?? building, userId);
      }),
  };
}

function sendCityBuildingsUpdate(websocket: WebSocket, update: CityBuildingsUpdate): void {
  const payload = JSON.stringify(update);
  websocket.send(payload);
  recordWebSocketMessage('worldUpdate', payload);
  if (update.full) {
    websocketVisibleBuildingIds.set(
      websocket,
      new Set(update.buildings.map((building) => building.id)),
    );
  } else {
    const visibleIds = websocketVisibleBuildingIds.get(websocket) ?? new Set<string>();
    for (const building of update.upsert) visibleIds.add(building.id);
    for (const buildingId of update.removed) visibleIds.delete(buildingId);
    websocketVisibleBuildingIds.set(websocket, visibleIds);
  }
}

async function deliverCityBuildingSnapshot(
  websocket: WebSocket,
  cityId: string,
  revision: number,
  summaries: readonly WorldResidentialBuilding[],
): Promise<void> {
  const userId = getWebSocketOwnerId(websocket);
  const [citySummaries, ownedBuildings] = await Promise.all([
    Promise.resolve(summaries.filter((building) => building.cityId === cityId)),
    getOwnedResidentialBuildings(cityId, userId ?? ''),
  ]);
  if (
    websocket.readyState !== WebSocket.OPEN ||
    websocketRoadCity.get(websocket) !== cityId
  ) {
    return;
  }
  sendCityBuildingsUpdate(
    websocket,
    createCityBuildingsSnapshot(
      cityId,
      revision,
      citySummaries,
      ownedBuildings,
      userId,
    ),
  );
}

async function deliverCityBuildingDelta(
  delta: WorldDelta<WorldResidentialBuilding>,
): Promise<void> {
  if (!delta.buildings) return;
  const groups = new Map<string, { cityId: string; userId: string; clients: WebSocket[] }>();
  for (const client of clients) {
    const cityId = websocketRoadCity.get(client);
    const userId = getWebSocketOwnerId(client);
    if (
      client.readyState !== WebSocket.OPEN ||
      !websocketCityBuildingSyncSupport.get(client) ||
      !cityId ||
      !userId
    ) {
      continue;
    }
    const key = `${cityId}\u0000${userId}`;
    const group = groups.get(key) ?? { cityId, userId, clients: [] };
    group.clients.push(client);
    groups.set(key, group);
  }

  for (const group of groups.values()) {
    const changedOwnedIds = delta.buildings.upsert
      .filter(
        (building) => building.cityId === group.cityId && building.ownerId === group.userId,
      )
      .map((building) => building.id);
    const ownedBuildings = await getOwnedResidentialBuildingsByIds(
      group.cityId,
      group.userId,
      changedOwnedIds,
    );
    const ownedById = new Map(ownedBuildings.map((building) => [building.id, building]));

    for (const client of group.clients) {
      if (
        client.readyState !== WebSocket.OPEN ||
        websocketRoadCity.get(client) !== group.cityId
      ) {
        continue;
      }
      const visibleIds = websocketVisibleBuildingIds.get(client) ?? new Set<string>();
      const upsert: WorldBuilding[] = [];
      const removed: string[] = [];
      for (const building of delta.buildings.upsert) {
        if (building.cityId === group.cityId) {
          const fullBuilding =
            building.ownerId === group.userId ? ownedById.get(building.id) : undefined;
          upsert.push(createPlayerBuilding(fullBuilding ?? building, group.userId));
        } else if (visibleIds.has(building.id)) {
          removed.push(building.id);
        }
      }
      for (const buildingId of delta.buildings.removed) {
        if (visibleIds.has(buildingId)) removed.push(buildingId);
      }
      if (upsert.length === 0 && removed.length === 0) continue;
      sendCityBuildingsUpdate(client, {
        type: 'city_buildings',
        cityId: group.cityId,
        revision: delta.revision,
        full: false,
        upsert,
        removed: [...new Set(removed)],
      });
    }
  }
}

async function deliverCities(message: string): Promise<void> {
  let update: unknown;
  try {
    update = JSON.parse(message);
  } catch (error) {
    console.error('Não foi possível interpretar a atualização de cidades do Redis:', error);
    return;
  }
  if (typeof update !== 'object' || update === null || !('type' in update)) {
    console.error('O Redis publicou uma atualização de cidades inválida.');
    return;
  }

  if ('type' in update && update.type === 'world_publication') {
    if (
      !('full' in update) ||
      !isFullWorldUpdate(update.full) ||
      !('delta' in update) ||
      (update.delta !== null &&
        (typeof update.delta !== 'object' ||
          update.delta === null ||
          !('type' in update.delta) ||
          update.delta.type !== 'world_delta' ||
          !('revision' in update.delta) ||
          !Number.isInteger(update.delta.revision)))
    ) {
      console.error('O Redis publicou uma sincronização incremental inválida.');
      return;
    }

    const publication = update as WorldPublication;
    const activeClients = [...clients].filter(
      (client) => client.readyState === WebSocket.OPEN,
    );
    const needsLegacySnapshot = activeClients.some(
      (client) =>
        !websocketCityBuildingSyncSupport.get(client) &&
        !(
          websocketWorldDeltaSupport.get(client) &&
          websocketWorldInitialized.get(client) &&
          publication.delta
        ),
    );
    const needsLegacyRoads = [...clients].some(
      (client) =>
        client.readyState === WebSocket.OPEN &&
        !websocketCityRoadSyncSupport.get(client) &&
        !(
          websocketWorldDeltaSupport.get(client) &&
          websocketWorldInitialized.get(client) &&
          publication.delta
        ) &&
        publication.full.roads === undefined,
    );
    const changedLegacyIds = activeClients.some(
      (client) =>
        !websocketCityBuildingSyncSupport.get(client) &&
        websocketWorldDeltaSupport.get(client) &&
        websocketWorldInitialized.get(client) &&
        publication.delta,
    )
      ? publication.delta?.buildings?.upsert.map((building) => building.id) ?? []
      : [];
    const [legacyRoads, legacySnapshotBuildings, changedLegacyBuildings] = await Promise.all([
      needsLegacyRoads ? getAllRoadTiles() : Promise.resolve(undefined),
      needsLegacySnapshot ? getLegacyResidentialBuildings() : Promise.resolve(undefined),
      getLegacyResidentialBuildingsByIds(changedLegacyIds),
    ]);
    const changedLegacyBuildingsById = new Map(
      changedLegacyBuildings.map((building) => [building.id, building]),
    );
    for (const client of activeClients) {
      const sendDelta = Boolean(
        websocketWorldDeltaSupport.get(client) &&
          websocketWorldInitialized.get(client) &&
          publication.delta,
      );
      const userId = getWebSocketOwnerId(client);
      if (websocketCityBuildingSyncSupport.get(client)) {
        if (sendDelta && publication.delta) {
          const payload = JSON.stringify(
            createCityScopedWorldDelta(publication.delta, userId),
          );
          client.send(payload);
          recordWebSocketMessage('worldUpdate', payload);
          websocketWorldRevision.set(client, publication.delta.revision);
          continue;
        }

        const fullUpdate: FullWorldUpdate = {
          ...publication.full,
          buildings: [],
          ...(!websocketCityRoadSyncSupport.get(client) &&
          publication.full.roads === undefined
            ? { roads: legacyRoads ?? [] }
            : {}),
        };
        const payload = JSON.stringify(createPlayerWorldUpdate(fullUpdate, userId));
        client.send(payload);
        recordWebSocketMessage('worldUpdate', payload);
        websocketWorldInitialized.set(client, true);
        websocketWorldRevision.set(client, publication.full.revision ?? 0);
        websocketVisibleBuildingIds.set(client, new Set());
        const cityId = websocketRoadCity.get(client);
        if (cityId) {
          await deliverCityBuildingSnapshot(
            client,
            cityId,
            publication.full.revision ?? 0,
            publication.full.buildings,
          );
        }
        continue;
      }

      if (sendDelta && publication.delta) {
        const payload = JSON.stringify(
          createLegacyWorldDelta(publication.delta, changedLegacyBuildingsById, userId),
        );
        client.send(payload);
        recordWebSocketMessage('worldUpdate', payload);
        websocketWorldRevision.set(client, publication.delta.revision);
        continue;
      }

      const fullUpdate: FullWorldUpdate = {
        ...publication.full,
        buildings: legacySnapshotBuildings ?? [],
        ...(!websocketCityRoadSyncSupport.get(client) &&
        publication.full.roads === undefined
          ? { roads: legacyRoads ?? [] }
          : {}),
      };
      const payload = JSON.stringify(createPlayerWorldUpdate(fullUpdate, userId));
      client.send(payload);
      recordWebSocketMessage('worldUpdate', payload);
      websocketWorldInitialized.set(client, true);
      websocketWorldRevision.set(client, publication.full.revision ?? 0);
    }
    if (publication.delta) await deliverCityBuildingDelta(publication.delta);
    return;
  }

  if (!isFullWorldUpdate(update)) {
    console.error('O Redis publicou uma atualização de cidades inválida.');
    return;
  }

  const legacyRoads = [...clients].some(
    (client) =>
      client.readyState === WebSocket.OPEN &&
      !websocketCityBuildingSyncSupport.get(client) &&
      !websocketCityRoadSyncSupport.get(client) &&
      update.roads === undefined,
  )
    ? await getAllRoadTiles()
    : undefined;
  for (const client of clients) {
    if (client.readyState === WebSocket.OPEN) {
      const userId = getWebSocketOwnerId(client);
      if (websocketCityBuildingSyncSupport.get(client)) {
        const fullUpdate: FullWorldUpdate = {
          ...update,
          buildings: [],
          ...(!websocketCityRoadSyncSupport.get(client) && update.roads === undefined
            ? { roads: legacyRoads ?? [] }
            : {}),
        };
        const payload = JSON.stringify(createPlayerWorldUpdate(fullUpdate, userId));
        client.send(payload);
        recordWebSocketMessage('worldUpdate', payload);
        websocketWorldInitialized.set(client, false);
        websocketWorldRevision.set(client, update.revision ?? 0);
        websocketVisibleBuildingIds.set(client, new Set());
        const cityId = websocketRoadCity.get(client);
        if (cityId) {
          const summaries = update.buildings.map(toWorldBuildingSummary);
          await deliverCityBuildingSnapshot(
            client,
            cityId,
            update.revision ?? 0,
            summaries,
          );
        }
        continue;
      }
      const payload = JSON.stringify(
        createPlayerWorldUpdate(
          !websocketCityRoadSyncSupport.get(client) && update.roads === undefined
            ? { ...update, roads: legacyRoads ?? [] }
            : update,
          getWebSocketOwnerId(client),
        ),
      );
      client.send(payload);
      recordWebSocketMessage('worldUpdate', payload);
      websocketWorldInitialized.set(client, false);
      websocketWorldRevision.set(client, update.revision ?? 0);
    }
  }
}

async function deliverRoadChanges(message: string): Promise<void> {
  let update: unknown;
  try {
    update = JSON.parse(message);
  } catch (error) {
    console.error('Não foi possível interpretar as mudanças de estradas do Redis:', error);
    return;
  }
  if (!isCityRoadUpdate(update) || update.full) {
    console.error('O Redis publicou uma mudança de estradas inválida.');
    return;
  }

  const payload = JSON.stringify(update);
  for (const client of clients) {
    if (
      client.readyState === WebSocket.OPEN &&
      websocketCityRoadSyncSupport.get(client) &&
      websocketRoadCity.get(client) === update.cityId
    ) {
      client.send(payload);
      recordWebSocketMessage('worldUpdate', payload);
    }
  }

  const legacyClients = [...clients].filter(
    (client) =>
      client.readyState === WebSocket.OPEN &&
      !websocketCityRoadSyncSupport.get(client),
  );
  if (legacyClients.length === 0) return;

  const [world, roads, cachedState] = await Promise.all([
    getWorldEntities(),
    getAllRoadTiles(),
    redis.get(WORLD_SYNC_STATE_KEY),
  ]);
  let revision = 0;
  if (cachedState !== null) {
    try {
      const parsed: unknown = JSON.parse(cachedState);
      if (isWorldSyncState(parsed)) revision = parsed.revision;
    } catch (error) {
      console.error('Não foi possível ler a revisão para o cliente WebSocket legado:', error);
    }
  }
  const full: FullWorldUpdate = { type: 'cities', revision, ...world, roads };
  for (const client of legacyClients) {
    const legacyPayload = JSON.stringify(
      createPlayerWorldUpdate(full, getWebSocketOwnerId(client)),
    );
    client.send(legacyPayload);
    recordWebSocketMessage('worldUpdate', legacyPayload);
    websocketWorldInitialized.set(client, true);
  }
}

async function publishSnapshot() {
  const snapshot = await getSnapshot();
  await redis.publish(SNAPSHOT_CHANNEL, JSON.stringify(snapshot));
}

async function publishDailyFullWorldStateIfDue(): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const stateReadStartedAt = performance.now();
    const { rows } = await client.query<{
      day: string;
      hour: number;
      minute: number;
      last_full_world_sync_day: string | null;
    }>(
      `SELECT to_char(world_time AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
              EXTRACT(HOUR FROM world_time AT TIME ZONE 'UTC')::int AS hour,
              EXTRACT(MINUTE FROM world_time AT TIME ZONE 'UTC')::int AS minute,
              to_char(last_full_world_sync_day, 'YYYY-MM-DD') AS last_full_world_sync_day
       FROM world_state
       WHERE id = 1
       FOR UPDATE`,
    );
    const stateReadLockMs = performance.now() - stateReadStartedAt;
    const state = rows[0];
    if (!state) throw new Error('O relógio global ainda não foi inicializado.');
    if (
      !isPastDailyWorldRefreshTime(state.hour, state.minute) ||
      state.last_full_world_sync_day === state.day
    ) {
      await client.query('COMMIT');
      return;
    }

    const publicationCounts = emptyPerformanceCounts();
    await measurePerformanceStage(
      'publicação completa do mundo',
      `${String(state.hour).padStart(2, '0')}:${String(state.minute).padStart(2, '0')}`,
      state.day,
      randomUUID(),
      publicationCounts,
      async () => {
        Object.assign(publicationCounts, await publishCities(true));
        await client.query(
          'UPDATE world_state SET last_full_world_sync_day = $1::date WHERE id = 1',
          [state.day],
        );
        await client.query('COMMIT');
      },
      stateReadLockMs,
      false,
      2,
    );
  } catch (error) {
    await client.query('ROLLBACK').catch((rollbackError: unknown) => {
      console.error('Não foi possível reverter a sincronização diária do mundo:', rollbackError);
    });
    throw error;
  } finally {
    client.release();
  }
}

interface TemporaryWorkerPool {
  cityId: string;
  size: number;
  available: number;
  technique: number;
  qualification: number;
  eligiblePlayerIds: Set<string>;
}

async function getCityActiveWorkerAverages(
  client: PoolClient,
  cityIds: readonly string[],
): Promise<Map<string, ReturnType<typeof getTemporaryWorkerAverages>>> {
  const uniqueCityIds = [...new Set(cityIds)];
  if (uniqueCityIds.length === 0) return new Map();

  const { rows: activeProfiles } = await client.query<{
    city_id: string;
    people: number;
    wellbeing: number;
    qualification: number;
  }>(
    `SELECT residents.city_id, residents.people, residents.wellbeing,
            residents.qualification
     FROM (
       SELECT home.city_id, population.people,
              home.wellbeing::float8 AS wellbeing,
              population.average_qualification::float8 AS qualification
       FROM resident_population_groups population
       JOIN all_buildings home ON home.id = population.residence_id
       WHERE home.city_id = ANY($1::uuid[])
         AND home.status = 'completed'
         AND home.building_type = ANY($2::text[])
         AND population.status = 'active'
       UNION ALL
       SELECT home.city_id, 1 AS people,
              home.wellbeing::float8 AS wellbeing,
              person.qualification::float8 AS qualification
       FROM extraordinary_residents person
       JOIN all_buildings home ON home.id = person.residence_id
       WHERE person.city_id = ANY($1::uuid[])
         AND home.status = 'completed'
         AND home.building_type = ANY($2::text[])
         AND person.status = 'active'
     ) residents`,
    [uniqueCityIds, CITY_RESIDENCE_TYPES],
  );
  const profilesByCity = new Map<string, TemporaryWorkerProfile[]>();
  for (const profile of activeProfiles) {
    const profiles = profilesByCity.get(profile.city_id) ?? [];
    profiles.push({
      count: profile.people,
      technique: getWorkerTechnique(profile.wellbeing),
      qualification: profile.qualification,
    });
    profilesByCity.set(profile.city_id, profiles);
  }

  return new Map(uniqueCityIds.map((cityId) => [
    cityId,
    getTemporaryWorkerAverages(profilesByCity.get(cityId) ?? []),
  ]));
}

async function getTemporaryWorkerPools(
  client: PoolClient,
  cityIds: readonly string[],
  knownPatrimonies?: ReadonlyMap<string, number>,
): Promise<Map<string, TemporaryWorkerPool>> {
  const uniqueCityIds = [...new Set(cityIds)];
  const pools = new Map<string, TemporaryWorkerPool>();
  if (uniqueCityIds.length === 0) return pools;

  const { rows: owners } = await client.query<{ city_id: string; user_id: string }>(
    `SELECT DISTINCT building.city_id, building.created_by AS user_id
     FROM all_buildings building
     LEFT JOIN municipality_accounts municipal
       ON municipal.account_id = building.created_by
     WHERE building.city_id = ANY($1::uuid[])
       AND municipal.account_id IS NULL`,
    [uniqueCityIds],
  );
  const ownerIds = [...new Set(owners.map((owner) => owner.user_id))];
  const missingPatrimonyIds = knownPatrimonies
    ? ownerIds.filter((ownerId) => !knownPatrimonies.has(ownerId))
    : ownerIds;
  const calculatedPatrimonies = missingPatrimonyIds.length > 0
    ? await getPlayerTotalPatrimonies(client, missingPatrimonyIds)
    : new Map<string, number>();
  const patrimonyOf = (ownerId: string): number => {
    const patrimony = knownPatrimonies?.get(ownerId) ??
      calculatedPatrimonies.get(ownerId);
    if (patrimony === undefined) {
      throw new Error(`O patrimônio total do jogador ${ownerId} não foi calculado.`);
    }
    return patrimony;
  };
  const eligiblePlayerIdsByCity = new Map<string, Set<string>>();
  for (const owner of owners) {
    if (!isEligibleForTemporaryWorkers(patrimonyOf(owner.user_id))) continue;
    const eligible = eligiblePlayerIdsByCity.get(owner.city_id) ?? new Set<string>();
    eligible.add(owner.user_id);
    eligiblePlayerIdsByCity.set(owner.city_id, eligible);
  }

  const activeWorkerAveragesByCity = await getCityActiveWorkerAverages(
    client,
    uniqueCityIds,
  );

  const { rows: assignedWorkers } = await client.query<{
    city_id: string;
    workers: number;
  }>(
    `SELECT temporary_city_id AS city_id, COALESCE(SUM(count), 0)::int AS workers
     FROM job_assignments
     WHERE temporary_city_id = ANY($1::uuid[])
     GROUP BY temporary_city_id`,
    [uniqueCityIds],
  );
  const assignedByCity = new Map(
    assignedWorkers.map((row) => [row.city_id, row.workers]),
  );
  for (const cityId of uniqueCityIds) {
    const eligiblePlayerIds = eligiblePlayerIdsByCity.get(cityId) ?? new Set<string>();
    const size = getTemporaryWorkerPoolSize(eligiblePlayerIds.size);
    const averages = activeWorkerAveragesByCity.get(cityId);
    if (!averages) {
      throw new Error(`A média da força de trabalho da cidade ${cityId} não foi calculada.`);
    }
    pools.set(cityId, {
      cityId,
      size,
      available: Math.max(0, size - (assignedByCity.get(cityId) ?? 0)),
      technique: averages.technique,
      qualification: averages.qualification,
      eligiblePlayerIds,
    });
  }
  return pools;
}

async function getCities(): Promise<CityAssembly[]> {
  const [
    { rows },
    { rows: workplaceRows },
    { rows: residenceRows },
    { rows: consumptionSpendingRows },
  ] = await Promise.all([
    pool.query<{
      id: string;
      name: string;
      center_x: number;
      center_y: number;
      minimum_wage: number;
      population: number;
      population_change_last_month: number;
      zones: CityZone[];
      municipal_laws: unknown;
      proposed_laws: unknown;
    }>(
      `SELECT city.id, city.name, city.center_x, city.center_y, city.minimum_wage,
            city.municipal_laws,
            city.population_change_last_month,
            proposal.proposed_laws,
            COALESCE((
              SELECT SUM(home.occupants)::integer
              FROM all_buildings AS home
              WHERE home.city_id = city.id
            ), 0) AS population,
            COALESCE(
              json_agg(json_build_object(
                'id', zone.id,
                'cityId', zone.city_id,
                'type', zone.zone_type,
                'minX', zone.min_x,
                'minY', zone.min_y,
                'maxX', zone.max_x,
                'maxY', zone.max_y
              ) ORDER BY zone.min_y, zone.min_x)
                FILTER (WHERE zone.id IS NOT NULL),
              '[]'::json
            ) AS zones
     FROM city_assemblies AS city
     LEFT JOIN city_zones AS zone ON zone.city_id = city.id
     LEFT JOIN municipal_law_proposals proposal
       ON proposal.city_id = city.id AND proposal.status = 'voting'
     GROUP BY city.id, proposal.proposed_laws
     ORDER BY city.created_at, city.id`,
    ),
    pool.query<{
      city_id: string;
      building_type: ResidenceType;
      status: ResidentialBuilding['status'];
      active: boolean;
      wage: number;
      desired_workers: number;
      minimum_worker_technique: number;
      employed: number;
    }>(
      `SELECT b.city_id, b.building_type, b.status, b.active, b.wage, b.desired_workers,
              b.minimum_worker_technique,
              COALESCE(SUM(j.count), 0)::int AS employed
       FROM all_buildings b
       LEFT JOIN job_assignments j ON j.workplace_id = b.id
       GROUP BY b.id`,
    ),
    pool.query<{
      city_id: string;
      building_type: ResidenceType;
      status: ResidentialBuilding['status'];
      occupants: number;
      wellbeing: number;
    }>(
      `SELECT city_id, building_type, status, occupants, wellbeing
       FROM all_buildings
       WHERE building_type = ANY($1::text[]) AND status = 'completed'`,
      [CITY_RESIDENCE_TYPES],
    ),
    pool.query<{ city_id: string; monthly_spending: number }>(
      `SELECT building.city_id, COALESCE(SUM(consumption.spent), 0)::float8 AS monthly_spending
       FROM residence_consumption consumption
       JOIN all_buildings building ON building.id = consumption.building_id
       WHERE consumption.day > (
         SELECT (world_time AT TIME ZONE 'UTC')::date - 30
         FROM world_state WHERE id = 1
       )
       GROUP BY building.city_id`,
    ),
  ]);
  const temporaryWorkerPools = await (async () => {
    const client = await pool.connect();
    try {
      return await getTemporaryWorkerPools(client, rows.map((row) => row.id));
    } finally {
      client.release();
    }
  })();
  const wellbeingByCity = getCityWellbeingById(residenceRows);
  const workplacesByCity = new Map<string, EmploymentSummaryWorkplace[]>();
  const monthlySpendingByCity = new Map(
    consumptionSpendingRows.map((row) => [row.city_id, row.monthly_spending]),
  );
  for (const row of workplaceRows) {
    const workplaces = workplacesByCity.get(row.city_id) ?? [];
    workplaces.push({
      type: row.building_type,
      status: row.status,
      active: row.active,
      wage: row.wage,
      desiredWorkers: row.desired_workers,
      employed: row.employed,
      minimumWorkerTechnique: row.minimum_worker_technique,
    });
    workplacesByCity.set(row.city_id, workplaces);
  }
  return rows.map((row) => {
    const currentLaws = parseMunicipalLaws(row.municipal_laws, demandBasicByProduct);
    const proposedLaws = row.proposed_laws
      ? parseMunicipalLaws(row.proposed_laws, demandBasicByProduct)
      : null;
    const lawProposalSummary =
      currentLaws && proposedLaws
        ? describeMunicipalLawChanges(currentLaws, proposedLaws)
        : undefined;
    const temporaryWorkerPool = temporaryWorkerPools.get(row.id);
    if (!temporaryWorkerPool) {
      throw new Error(`O pool temporário da cidade ${row.id} não foi carregado.`);
    }
    const employment = getEmploymentSummary(
      workplacesByCity.get(row.id) ?? [],
      temporaryWorkerPool.technique,
    );
    return {
      ...employment,
      id: row.id,
      name: row.name,
      centerX: row.center_x,
      centerY: row.center_y,
      minimumWage: row.minimum_wage,
      population: row.population,
      populationChangeLastMonth: row.population_change_last_month,
      wellbeing: wellbeingByCity.get(row.id) ?? 0,
      temporaryWorkersAvailable: temporaryWorkerPool.available,
      economy: calculateCityEconomy(
        monthlySpendingByCity.get(row.id) ?? 0,
        employment.averageWage,
        employment.employed,
      ),
      zones: row.zones,
      ...(lawProposalSummary && lawProposalSummary.length > 0
        ? { lawProposalSummary }
        : {}),
    };
  });
}

function isRoadTile(value: unknown): value is RoadTile {
  if (typeof value !== 'object' || value === null) return false;
  const road = value as Record<string, unknown>;
  return (
    Number.isInteger(road.x) &&
    Number.isInteger(road.y) &&
    typeof road.cityId === 'string'
  );
}

async function getAllRoadTiles(): Promise<RoadTile[]> {
  const { rows } = await pool.query<{ tile_x: number; tile_y: number; city_id: string }>(
    `SELECT tile_x, tile_y, city_id FROM road_tiles ORDER BY tile_y, tile_x`,
  );
  return rows.map((row) => ({
    x: row.tile_x,
    y: row.tile_y,
    cityId: row.city_id,
  }));
}

async function getAccountDisplayNames(userIds: readonly string[]): Promise<Map<string, string>> {
  const uniqueIds = [...new Set(userIds)];
  if (uniqueIds.length === 0) return new Map();
  const municipalAccountIds = uniqueIds.filter(isMunicipalityAccountId);

  const municipalityQuery: Promise<{ account_id: string; city_name: string }[]> =
    municipalAccountIds.length === 0
      ? Promise.resolve([])
      : pool.query<{ account_id: string; city_name: string }>(
          `SELECT account.account_id, city.name AS city_name
           FROM municipality_accounts account
           JOIN city_assemblies city ON city.id = account.city_id
           WHERE account.account_id = ANY($1::text[])`,
          [municipalAccountIds],
        ).then(({ rows }) => rows);
  const [userResult, municipalities] = await Promise.all([
    authPool.query<{ id: string; name: string | null }>(
      `SELECT id, name
       FROM "user"
       WHERE id::text = ANY($1::text[])`,
      [uniqueIds],
    ),
    municipalityQuery,
  ]);
  const names = new Map(
    userResult.rows.map((row) => [row.id, row.name?.trim() || 'Jogador']),
  );
  for (const row of municipalities) {
    names.set(row.account_id, `Prefeitura de ${row.city_name}`);
  }
  return names;
}

async function getLegacyResidentialBuildings(): Promise<LegacyWorldResidentialBuilding[]> {
  const { rows } = await pool.query<ResidentialBuildingRow & { created_by: string }>(
    `SELECT ${ALL_BUILDING_COLUMNS}, created_by
     FROM all_buildings
     ORDER BY started_at, id`,
  );
  const playerNames = await getAccountDisplayNames(rows.map((row) => row.created_by));
  return rows.map((row) => ({
    ...mapResidentialBuilding({
      ...row,
      owner_name: playerNames.get(row.created_by) ?? null,
    }),
    ownerId: row.created_by,
  }));
}

async function getWorldResidentialBuildings(cityId?: string): Promise<WorldResidentialBuilding[]> {
  const whereClause = cityId ? 'WHERE all_buildings.city_id = $1' : '';
  const values = cityId ? [cityId] : [];
  const { rows } = await pool.query<{
    id: string;
    building_type: ResidenceType;
    building_number: number;
    tile_x: number;
    tile_y: number;
    city_id: string;
    status: ResidentialBuilding['status'];
    active: boolean;
    road_connected: boolean;
    desired_workers: number;
    started_at: Date;
    completed_at: Date | null;
    created_by: string;
    sync_hash: string;
  }>(
    `WITH building_sync_rows AS MATERIALIZED (
       SELECT ${ALL_BUILDING_COLUMNS}, all_buildings.created_by
       FROM all_buildings
       ${whereClause}
     )
     SELECT id, building_type, building_number, tile_x, tile_y, city_id, status, active,
            road_connected,
            desired_workers, started_at, completed_at, created_by,
            md5(to_jsonb(building_sync_rows)::text) AS sync_hash
     FROM building_sync_rows
     ORDER BY started_at, id`,
    values,
  );
  const playerNames = await getAccountDisplayNames(rows.map((row) => row.created_by));
  return rows.map((row) => {
    const ownerName = playerNames.get(row.created_by) ?? null;
    const syncHash = createHash('md5')
      .update(JSON.stringify([row.sync_hash, ownerName]))
      .digest('hex');
    return {
      dataLevel: 'summary',
      id: row.id,
      ownerName: ownerName ?? 'Jogador',
      type: row.building_type,
      buildingNumber: row.building_number,
      x: row.tile_x,
      y: row.tile_y,
      cityId: row.city_id,
      status: row.status,
      roadConnected: row.road_connected,
      startedAt: row.started_at.toISOString(),
      completedAt: row.completed_at?.toISOString() ?? null,
      ownerId: row.created_by,
      syncHash,
      desiredWorkers: row.desired_workers,
    };
  });
}

async function getOwnedResidentialBuildings(
  cityId: string,
  ownerId: string,
): Promise<LegacyWorldResidentialBuilding[]> {
  const { rows } = await pool.query<ResidentialBuildingRow & { created_by: string }>(
    `SELECT ${ALL_BUILDING_COLUMNS}, created_by
     FROM all_buildings
     WHERE city_id = $1 AND created_by = $2
     ORDER BY started_at, id`,
    [cityId, ownerId],
  );
  const playerNames = await getAccountDisplayNames(rows.map((row) => row.created_by));
  return rows.map((row) => ({
    ...mapResidentialBuilding({
      ...row,
      owner_name: playerNames.get(row.created_by) ?? null,
    }),
    ownerId: row.created_by,
  }));
}

async function getOwnedResidentialBuildingsByIds(
  cityId: string,
  ownerId: string,
  ids: readonly string[],
): Promise<LegacyWorldResidentialBuilding[]> {
  if (ids.length === 0) return [];
  const { rows } = await pool.query<ResidentialBuildingRow & { created_by: string }>(
    `SELECT ${ALL_BUILDING_COLUMNS}, created_by
     FROM all_buildings
     WHERE city_id = $1 AND created_by = $2 AND id = ANY($3::uuid[])
     ORDER BY started_at, id`,
    [cityId, ownerId, ids],
  );
  const playerNames = await getAccountDisplayNames(rows.map((row) => row.created_by));
  return rows.map((row) => ({
    ...mapResidentialBuilding({
      ...row,
      owner_name: playerNames.get(row.created_by) ?? null,
    }),
    ownerId: row.created_by,
  }));
}

async function getLegacyResidentialBuildingsByIds(
  ids: readonly string[],
): Promise<LegacyWorldResidentialBuilding[]> {
  if (ids.length === 0) return [];
  const { rows } = await pool.query<ResidentialBuildingRow & { created_by: string }>(
    `SELECT ${ALL_BUILDING_COLUMNS}, created_by
     FROM all_buildings
     WHERE id = ANY($1::uuid[])
     ORDER BY started_at, id`,
    [ids],
  );
  const playerNames = await getAccountDisplayNames(rows.map((row) => row.created_by));
  return rows.map((row) => ({
    ...mapResidentialBuilding({
      ...row,
      owner_name: playerNames.get(row.created_by) ?? null,
    }),
    ownerId: row.created_by,
  }));
}

async function getWorldEntities(): Promise<WorldEntities<WorldResidentialBuilding>> {
  const [cities, buildings] = await Promise.all([
    getCities(),
    getWorldResidentialBuildings(),
  ]);
  return { cities, roads: [], buildings };
}

async function recordRoadTileChanges(
  client: PoolClient,
  changesByCity: ReadonlyMap<string, readonly Omit<RoadTileRevisionChange, 'revision'>[]>,
): Promise<CityRoadUpdate[]> {
  const updates: CityRoadUpdate[] = [];
  for (const [cityId, changes] of [...changesByCity].sort(([first], [second]) =>
    first.localeCompare(second),
  )) {
    if (changes.length === 0) continue;

    const { rows: revisionRows } = await client.query<{ revision: string }>(
      `INSERT INTO road_city_revisions (city_id, revision)
       VALUES ($1, 1)
       ON CONFLICT (city_id)
       DO UPDATE SET revision = road_city_revisions.revision + 1
       RETURNING revision::text`,
      [cityId],
    );
    const revision = Number(revisionRows[0]?.revision);
    if (!Number.isSafeInteger(revision) || revision < 1) {
      throw new Error(`A revisão das estradas da cidade ${cityId} é inválida.`);
    }

    await client.query(
      `INSERT INTO road_tile_changes (city_id, revision, tile_x, tile_y, operation)
       SELECT $1, $2, change.tile_x, change.tile_y, change.operation
       FROM UNNEST($3::integer[], $4::integer[], $5::text[])
         AS change(tile_x, tile_y, operation)`,
      [
        cityId,
        revision,
        changes.map(({ x }) => x),
        changes.map(({ y }) => y),
        changes.map(({ operation }) => operation),
      ],
    );

    const delta = createRoadTileDeltaSince(
      cityId,
      changes.map((change) => ({ ...change, revision })),
      revision - 1,
      revision,
    );
    updates.push({
      type: 'city_roads',
      cityId,
      revision,
      sync: false,
      baseRevision: revision - 1,
      full: false,
      ...delta,
    });
  }
  return updates;
}

async function publishRoadUpdates(updates: readonly CityRoadUpdate[]): Promise<void> {
  for (const update of updates) {
    await redis.publish(ROAD_CHANGES_CHANNEL, JSON.stringify(update));
  }
}

async function getCityRoadSyncUpdate(
  cityId: string,
  sinceRevision: number | null,
): Promise<CityRoadUpdate> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const { rows: revisionRows } = await client.query<{ revision: string }>(
      'SELECT revision::text FROM road_city_revisions WHERE city_id = $1',
      [cityId],
    );
    const revision = Number(revisionRows[0]?.revision ?? 0);
    if (!Number.isSafeInteger(revision) || revision < 0) {
      throw new Error(`A revisão das estradas da cidade ${cityId} é inválida.`);
    }

    if (sinceRevision === null || sinceRevision > revision) {
      const { rows } = await client.query<{
        tile_x: number;
        tile_y: number;
        city_id: string;
      }>(
        `SELECT tile_x, tile_y, city_id
         FROM road_tiles
         WHERE city_id = $1
         ORDER BY tile_y, tile_x`,
        [cityId],
      );
      await client.query('COMMIT');
      return {
        type: 'city_roads',
        cityId,
        revision,
        sync: true,
        full: true,
        roads: rows.map((row) => ({
          x: row.tile_x,
          y: row.tile_y,
          cityId: row.city_id,
        })),
      };
    }

    const { rows: changeRows } = await client.query<{
      revision: string;
      tile_x: number;
      tile_y: number;
      operation: 'upsert' | 'remove';
    }>(
      `SELECT DISTINCT ON (tile_x, tile_y)
              revision::text, tile_x, tile_y, operation
       FROM road_tile_changes
       WHERE city_id = $1 AND revision > $2 AND revision <= $3
       ORDER BY tile_x, tile_y, revision DESC`,
      [cityId, sinceRevision, revision],
    );
    const delta = createRoadTileDeltaSince(
      cityId,
      changeRows.map((change) => ({
        revision: Number(change.revision),
        x: change.tile_x,
        y: change.tile_y,
        operation: change.operation,
      })),
      sinceRevision,
      revision,
    );
    await client.query('COMMIT');
    return {
      type: 'city_roads',
      cityId,
      revision,
      sync: true,
      baseRevision: sinceRevision,
      full: false,
      ...delta,
    };
  } catch (error) {
    await client.query('ROLLBACK').catch((rollbackError: unknown) => {
      console.error('Não foi possível reverter a sincronização das estradas:', rollbackError);
    });
    throw error;
  } finally {
    client.release();
  }
}

async function handleRoadViewRequest(
  websocket: WebSocket,
  request: RoadViewRequest,
): Promise<void> {
  if (request.position === null) {
    websocketRoadCity.delete(websocket);
    websocketVisibleBuildingIds.delete(websocket);
    return;
  }

  const { position, requestId } = request;
  const { rows } = await pool.query<{
    id: string;
    center_x: number;
    center_y: number;
  }>(
    'SELECT id, center_x, center_y FROM city_assemblies WHERE id = $1',
    [position.cityId],
  );
  if (websocketRoadViewRequestId.get(websocket) !== requestId) return;
  const city = rows[0]
    ? getCityAtPosition(
        [{ id: rows[0].id, centerX: rows[0].center_x, centerY: rows[0].center_y }],
        position,
      )
    : null;
  if (!city) {
    websocketRoadCity.delete(websocket);
    const errorPayload = JSON.stringify({
      type: 'road_sync_error',
      message: 'A cidade solicitada não contém o viewpoint informado.',
    });
    websocket.send(errorPayload);
    recordWebSocketMessage('cityRoadUpdate', errorPayload);
    return;
  }

  websocketRoadCity.set(websocket, city.id);
  const worldSyncState = await redis.get(WORLD_SYNC_STATE_KEY);
  let worldRevision = 0;
  if (worldSyncState !== null) {
    try {
      const parsed: unknown = JSON.parse(worldSyncState);
      if (isWorldSyncState(parsed)) worldRevision = parsed.revision;
    } catch (error) {
      console.error('Não foi possível ler a revisão para a sincronização de construções:', error);
    }
  }
  const [update, buildingSummaries, ownedBuildings] = await Promise.all([
    getCityRoadSyncUpdate(city.id, request.sinceRevision),
    websocketCityBuildingSyncSupport.get(websocket)
      ? getWorldResidentialBuildings(city.id)
      : Promise.resolve([]),
    websocketCityBuildingSyncSupport.get(websocket)
      ? getOwnedResidentialBuildings(city.id, getWebSocketOwnerId(websocket) ?? '')
      : Promise.resolve([]),
  ]);
  if (
    websocket.readyState !== WebSocket.OPEN ||
    websocketRoadViewRequestId.get(websocket) !== requestId ||
    websocketRoadCity.get(websocket) !== city.id
  ) {
    return;
  }
  const payload = JSON.stringify(update);
  websocket.send(payload);
  recordWebSocketMessage('cityRoadUpdate', payload);

  if (websocketCityBuildingSyncSupport.get(websocket)) {
    sendCityBuildingsUpdate(
      websocket,
      createCityBuildingsSnapshot(
        city.id,
        worldRevision,
        buildingSummaries,
        ownedBuildings,
        getWebSocketOwnerId(websocket),
      ),
    );
  }
}

async function withWorldSyncLock<Result>(
  operation: (assertOwned: () => void) => Promise<Result>,
): Promise<Result> {
  const token = randomUUID();
  const deadline = Date.now() + WORLD_SYNC_LOCK_WAIT_MS;
  let acquired = false;
  while (Date.now() < deadline) {
    if (
      await redis.set(WORLD_SYNC_LOCK_KEY, token, {
        NX: true,
        EX: WORLD_SYNC_LOCK_LEASE_SECONDS,
      })
    ) {
      acquired = true;
      break;
    }
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 50));
  }
  if (!acquired) {
    throw new Error('Não foi possível adquirir o bloqueio de sincronização do mundo.');
  }

  let lockLost = false;
  const renewTimer = setInterval(() => {
    void redis
      .eval(
        "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('expire', KEYS[1], ARGV[2]) else return 0 end",
        {
          keys: [WORLD_SYNC_LOCK_KEY],
          arguments: [token, String(WORLD_SYNC_LOCK_LEASE_SECONDS)],
        },
      )
      .then((renewed) => {
        if (Number(renewed) !== 1) lockLost = true;
      })
      .catch((error: unknown) => {
        lockLost = true;
        console.error('Não foi possível renovar o bloqueio de sincronização do mundo:', error);
      });
  }, Math.floor((WORLD_SYNC_LOCK_LEASE_SECONDS * 1000) / 3));

  const assertOwned = () => {
    if (lockLost) {
      throw new Error('O bloqueio de sincronização do mundo foi perdido.');
    }
  };
  let result!: Result;
  let operationFailed = false;
  let operationError: unknown;
  try {
    result = await operation(assertOwned);
    assertOwned();
  } catch (error) {
    operationFailed = true;
    operationError = error;
  } finally {
    clearInterval(renewTimer);
    try {
      await redis.eval(
        "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end",
        { keys: [WORLD_SYNC_LOCK_KEY], arguments: [token] },
      );
    } catch (error) {
      console.error('Não foi possível liberar o bloqueio de sincronização do mundo:', error);
      if (!operationFailed) {
        operationFailed = true;
        operationError = error;
      }
    }
  }
  if (operationFailed) throw operationError;
  return result;
}

function isWorldEntities(value: unknown): value is WorldEntities<WorldResidentialBuilding> {
  return (
    typeof value === 'object' &&
    value !== null &&
    'cities' in value &&
    Array.isArray(value.cities) &&
    value.cities.every(
      (city) =>
        typeof city === 'object' &&
        city !== null &&
        'id' in city &&
        typeof city.id === 'string',
    ) &&
    'roads' in value &&
    Array.isArray(value.roads) &&
    value.roads.every(
      (road) =>
        typeof road === 'object' &&
        road !== null &&
        'x' in road &&
        Number.isInteger(road.x) &&
        'y' in road &&
        Number.isInteger(road.y),
    ) &&
    'buildings' in value &&
    Array.isArray(value.buildings) &&
    value.buildings.every(
      (building) =>
        typeof building === 'object' &&
        building !== null &&
        'id' in building &&
        typeof building.id === 'string' &&
        'ownerId' in building &&
        typeof building.ownerId === 'string',
    )
  );
}

function isWorldSyncState(value: unknown): value is WorldSyncState {
  return (
    typeof value === 'object' &&
    value !== null &&
    'revision' in value &&
    typeof value.revision === 'number' &&
    Number.isInteger(value.revision) &&
    value.revision >= 0 &&
    'entities' in value &&
    isWorldEntities(value.entities)
  );
}

async function publishCities(forceFull = false): Promise<PerformanceEntityCounts> {
  return withWorldSyncLock(async (assertOwned) => {
    const current = await getWorldEntities();
    assertOwned();
    const cachedState = await redis.get(WORLD_SYNC_STATE_KEY);
    let previousState: WorldSyncState | null = null;
    if (cachedState !== null) {
      try {
        const parsed: unknown = JSON.parse(cachedState);
        if (isWorldSyncState(parsed)) {
          previousState = parsed;
        } else {
          console.error('O estado de sincronização do mundo no Redis está inválido; será recriado.');
        }
      } catch (error) {
        console.error('Não foi possível interpretar o estado de sincronização do mundo no Redis:', error);
      }
    }

    const delta = previousState
      ? createWorldDelta(
          { ...previousState.entities, roads: [] },
          current,
          previousState.revision + 1,
        )
      : null;
    const revision = previousState
      ? previousState.revision + (delta ? 1 : 0)
      : 1;
    const sendFull = forceFull || previousState === null;
    if (!sendFull && delta === null) {
      return getWorldPerformanceEntityCounts(current.buildings);
    }

    const publication: WorldPublication = {
      type: 'world_publication',
      full: {
        type: 'cities',
        revision,
        cities: current.cities,
        buildings: current.buildings,
      },
      delta: sendFull ? null : delta,
    };
    assertOwned();
    await redis.publish(CITIES_CHANNEL, JSON.stringify(publication));
    assertOwned();
    await redis.set(
      WORLD_SYNC_STATE_KEY,
      JSON.stringify({ revision, entities: current } satisfies WorldSyncState),
    );
    return getWorldPerformanceEntityCounts(current.buildings);
  });
}

async function runDailyImmigration(): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const lockStartedAt = performance.now();
    await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
    const lockWaitMs = performance.now() - lockStartedAt;
    const { rows: stateRows } = await client.query<{ day: string; last_day: string | null }>(
      `SELECT to_char(world_time AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
              to_char(last_immigration_day, 'YYYY-MM-DD') AS last_day
       FROM world_state WHERE id = 1 FOR UPDATE`,
    );
    const state = stateRows[0];
    if (!state) {
      await client.query('ROLLBACK');
      return false;
    }

    const currentYear = Number(state.day.slice(0, 4));
    const { rows: municipalLawRows } = await client.query<{
      id: string;
      municipal_laws: unknown;
    }>('SELECT id, municipal_laws FROM city_assemblies FOR UPDATE');
    const municipalLawsByCityId = new Map<string, MunicipalLaws>();
    let changed = false;
    for (const city of municipalLawRows) {
      const laws = parseMunicipalLaws(city.municipal_laws, demandBasicByProduct);
      if (!laws) throw new Error(`As leis municipais de ${city.id} são inválidas.`);
      municipalLawsByCityId.set(city.id, laws);
    }
    const expireStoredLaws = async (): Promise<void> => {
      for (const [cityId, laws] of municipalLawsByCityId) {
        const updatedLaws = expireMunicipalLaws(laws, currentYear, state.day);
        if (JSON.stringify(laws) === JSON.stringify(updatedLaws)) continue;
        await client.query(
          'UPDATE city_assemblies SET municipal_laws = $1::jsonb WHERE id = $2',
          [JSON.stringify(updatedLaws), cityId],
        );
        municipalLawsByCityId.set(cityId, updatedLaws);
        changed = true;
      }
    };

    const currentDay = Date.parse(`${state.day}T00:00:00Z`);
    const lastDay = state.last_day ? Date.parse(`${state.last_day}T00:00:00Z`) : currentDay;
    const missedDays = Math.min(30, Math.round((currentDay - lastDay) / 86_400_000));
    if (missedDays <= 0) {
      const founderCities = await ensureInitialExtraordinaryResidents(client);
      if (founderCities.length > 0) {
        await reallocateResidentQualificationsForCities(
          client,
          state.day,
          emptyPerformanceCounts(),
          founderCities,
        );
      }
      if (!state.last_day) {
        await client.query('UPDATE world_state SET last_immigration_day = $1 WHERE id = 1', [state.day]);
      }
      await expireStoredLaws();
      await client.query('COMMIT');
      return changed || founderCities.length > 0;
    }

    const immigrationCounts = emptyPerformanceCounts();
    return await measurePerformanceStage(
      'imigração',
      '00:00',
      state.day,
      randomUUID(),
      immigrationCounts,
      async () => {
    const { rows } = await client.query<ResidentialBuildingRow & { created_by: string }>(
      `SELECT ${ALL_BUILDING_COLUMNS}, created_by
       FROM all_buildings WHERE status = 'completed'`,
    );
    Object.assign(immigrationCounts, getPerformanceEntityCounts(rows));
    const immigrationBuildings = rows.map((row) => ({
      ...mapResidentialBuilding(row),
      ownerId: row.created_by,
    }));
    const byCity = new Map<string, (ResidentialBuilding & { ownerId: string })[]>();
    for (const building of immigrationBuildings) {
      byCity.set(building.cityId, [...(byCity.get(building.cityId) ?? []), building]);
    }

    const playerOwnerIds = [...new Set(
      immigrationBuildings.flatMap((building) =>
        getResidenceDefinition(building.type)?.kind === 'residence' &&
          !isMunicipalityAccountId(building.ownerId)
          ? [building.ownerId]
          : [],
      ),
    )];
    const { rows: walletRows } = playerOwnerIds.length > 0
      ? await client.query<{ user_id: string; immigrants_received: number }>(
          `SELECT user_id, immigrants_received
           FROM player_wallets
           WHERE user_id = ANY($1::text[])
           FOR UPDATE`,
          [playerOwnerIds],
        )
      : { rows: [] };
    const immigrantsReceivedByOwner = new Map(
      walletRows.map((row) => [row.user_id, row.immigrants_received]),
    );
    const personalImmigrantsByOwner = new Map<string, number>();
    const buildingsById = new Map(immigrationBuildings.map((building) => [building.id, building]));
    const jobVacanciesByCityId = new Map<string, number>();
    const activeWorkerAveragesByCity = await getCityActiveWorkerAverages(
      client,
      [...municipalLawsByCityId.keys()],
    );
    const { rows: vacancyRows } = await client.query<{
      city_id: string;
      building_type: ResidenceType;
      status: ResidentialBuilding['status'];
      desired_workers: number;
      minimum_worker_technique: number;
      active: boolean;
      school_cycle_active: boolean;
      employed: number;
    }>(
      `SELECT workplace.city_id, workplace.building_type, workplace.status,
              workplace.desired_workers, workplace.minimum_worker_technique,
              workplace.active, workplace.school_cycle_active,
              COALESCE(SUM(assignment.count), 0)::int AS employed
       FROM all_buildings workplace
       LEFT JOIN job_assignments assignment ON assignment.workplace_id = workplace.id
       WHERE workplace.status = 'completed'
       GROUP BY workplace.id`,
    );
    const workplacesByCityId = new Map<string, EmploymentSummaryWorkplace[]>();
    for (const workplace of vacancyRows) {
      const cityWorkplaces = workplacesByCityId.get(workplace.city_id) ?? [];
      cityWorkplaces.push({
        type: workplace.building_type,
        wage: 0,
        desiredWorkers: workplace.desired_workers,
        status: workplace.status,
        employed: workplace.employed,
        minimumWorkerTechnique: workplace.minimum_worker_technique,
        active: workplace.active &&
          (!isSchoolType(workplace.building_type) || workplace.school_cycle_active),
      });
      workplacesByCityId.set(workplace.city_id, cityWorkplaces);
    }
    for (const cityId of municipalLawsByCityId.keys()) {
      const averages = activeWorkerAveragesByCity.get(cityId);
      if (!averages) {
        throw new Error(`A média da força de trabalho da cidade ${cityId} não foi calculada.`);
      }
      const eligibleOffers = getEmploymentSummary(
        workplacesByCityId.get(cityId) ?? [],
        averages.technique,
      );
      jobVacanciesByCityId.set(cityId, eligibleOffers.jobOffers);
    }
    const affectedCities = new Set<string>();
    const applyAdditions = async (
      additions: ReadonlyMap<string, number>,
    ): Promise<number> => {
      let totalAdded = 0;
      for (const [homeId, added] of additions) {
        const home = buildingsById.get(homeId);
        if (!home) {
          throw new Error(`Não foi possível localizar a residência imigrante ${homeId}.`);
        }
        home.occupants += added;
        totalAdded += added;
        changed = true;
        affectedCities.add(home.cityId);
        jobVacanciesByCityId.set(
          home.cityId,
          Math.max(0, (jobVacanciesByCityId.get(home.cityId) ?? 0) - added),
        );
        await addNewResidentsToResidence(client, home.id, added, 'active');
        await client.query('UPDATE all_buildings SET occupants = $2 WHERE id = $1', [
          home.id,
          home.occupants,
        ]);
      }
      return totalAdded;
    };

    for (let day = 0; day < missedDays; day += 1) {
      const immigrationDay = new Date(
        currentDay - (missedDays - day - 1) * 86_400_000,
      ).toISOString().slice(0, 10);
      for (const [cityId, homes] of byCity) {
        if (getCityPopulation(homes) < IMMIGRATION_POPULATION_LIMIT) {
          const additions = allocateImmigrants(homes);
          await applyAdditions(additions);
        }
        const festival = municipalLawsByCityId.get(cityId)?.localFestival;
        const remainingVacancies = jobVacanciesByCityId.get(cityId) ?? 0;
        if (
          festival &&
          remainingVacancies > 0 &&
          isMunicipalLocalFestivalActiveOnDay(festival, immigrationDay)
        ) {
          await applyAdditions(allocateFestivalImmigrants(homes, remainingVacancies));
        }
      }

      const personalHomesByOwner = new Map<string, (ResidentialBuilding & { ownerId: string })[]>();
      for (const homes of byCity.values()) {
        if (getCityPopulation(homes) < IMMIGRATION_POPULATION_LIMIT) continue;
        for (const home of homes) {
          if (
            isMunicipalityAccountId(home.ownerId) ||
            getResidenceDefinition(home.type)?.kind !== 'residence'
          ) continue;
          const ownerHomes = personalHomesByOwner.get(home.ownerId) ?? [];
          ownerHomes.push(home);
          personalHomesByOwner.set(home.ownerId, ownerHomes);
        }
      }
      for (const [ownerId, homes] of personalHomesByOwner) {
        const received = immigrantsReceivedByOwner.get(ownerId);
        if (received === undefined) {
          throw new Error(`A carteira do proprietário ${ownerId} não existe para contabilizar imigração.`);
        }
        const arrivals = getPersonalImmigrantArrivals(received);
        if (arrivals === 0) continue;
        const additions = allocateImmigrants(homes, arrivals);
        const added = await applyAdditions(additions);
        if (added === 0) continue;
        immigrantsReceivedByOwner.set(ownerId, received + added);
        personalImmigrantsByOwner.set(
          ownerId,
          (personalImmigrantsByOwner.get(ownerId) ?? 0) + added,
        );
      }
    }

    if (personalImmigrantsByOwner.size > 0) {
      const ownerIds = [...personalImmigrantsByOwner.keys()];
      const arrivals = [...personalImmigrantsByOwner.values()];
      const { rows: updatedWallets } = await client.query<{ user_id: string }>(
        `UPDATE player_wallets AS wallet
         SET immigrants_received = wallet.immigrants_received + arrivals.immigrant_count
         FROM UNNEST($1::text[], $2::integer[]) AS arrivals(user_id, immigrant_count)
         WHERE wallet.user_id = arrivals.user_id
           AND wallet.immigrants_received + arrivals.immigrant_count <= $3
         RETURNING wallet.user_id`,
        [ownerIds, arrivals, PERSONAL_IMMIGRATION_LIMIT],
      );
      if (updatedWallets.length !== ownerIds.length) {
        throw new Error('Não foi possível persistir todas as cotas de imigração pessoal.');
      }
    }
    const founderCities = await ensureInitialExtraordinaryResidents(client);
    for (const cityId of founderCities) affectedCities.add(cityId);
    if (affectedCities.size > 0) {
      await reallocateResidentQualificationsForCities(
        client,
        state.day,
        immigrationCounts,
        [...affectedCities],
      );
      changed = true;
    }
    await expireStoredLaws();
    await client.query('UPDATE world_state SET last_immigration_day = $1 WHERE id = 1', [state.day]);
    await client.query('COMMIT');
    return changed;
      },
      lockWaitMs,
      false,
      3,
    );
  } catch (error) {
    await client.query('ROLLBACK').catch((rollbackError: unknown) => {
      console.error('Não foi possível reverter a imigração diária:', rollbackError);
    });
    throw error;
  } finally {
    client.release();
  }
}

async function applyResidenceRelocations(
  client: PoolClient,
  day: string,
  counts: PerformanceEntityCounts,
  sourceResidenceId?: string,
  reallocateOnly = false,
): Promise<ResidenceRelocation[]> {
  const { rows: residences } = await client.query<{
    id: string;
    created_by: string;
    city_id: string;
    building_type: ResidenceType;
    tile_x: number;
    tile_y: number;
    rent: number;
    occupants: number;
    residence_production_daily_income: number;
    active: boolean;
  }>(
    `SELECT id, created_by, city_id, building_type, active, tile_x, tile_y, rent, occupants,
            residence_production_daily_income
     FROM all_buildings
     WHERE status = 'completed' AND active = TRUE`,
  );
  counts.residences = residences.filter(
    (row) => getResidenceDefinition(row.building_type)?.kind === 'residence',
  ).length;
  const { rows: workplaces } = await client.query<{
    id: string;
    city_id: string;
    building_type: ResidenceType;
    tile_x: number;
    tile_y: number;
    wage: number;
    desired_workers: number;
    status: ResidentialBuilding['status'];
    employed: number;
    active: boolean;
  }>(
    `SELECT workplace.id, workplace.city_id, workplace.building_type,
            workplace.tile_x, workplace.tile_y, workplace.wage,
            workplace.desired_workers, workplace.status, workplace.active,
            COALESCE(SUM(assignment.count), 0)::int AS employed
     FROM all_buildings workplace
     LEFT JOIN job_assignments assignment ON assignment.workplace_id = workplace.id
     WHERE workplace.active = TRUE
     GROUP BY workplace.id`,
  );
  const { rows: assignments } = await client.query<{
    workplace_id: string;
    residence_id: string | null;
    count: number;
  }>('SELECT workplace_id, residence_id, count FROM job_assignments');
  const assignmentsForIncome = assignments.flatMap((row) => row.residence_id === null ? [] : [{
    workplaceId: row.workplace_id,
    residenceId: row.residence_id,
    count: row.count,
  }]);
  const averageIncomes = getAverageIncomes(
    residences.map((row) => ({ id: row.id })),
    new Map(workplaces.map((row) => [row.id, row.wage])),
    assignmentsForIncome,
  );
  for (const residence of residences) {
    if (isFixedProductionResidence(residence.building_type)) {
      averageIncomes.set(residence.id, residence.residence_production_daily_income);
    }
  }
  const residentialRows = residences.filter(
    (row) => getResidenceDefinition(row.building_type)?.kind === 'residence',
  );
  const ownerPatrimonies = await getPlayerTotalPatrimonies(
    client,
    residentialRows.map((row) => row.created_by),
  );
  const employedByResidence = new Map<string, number>();
  for (const assignment of assignmentsForIncome) {
    employedByResidence.set(
      assignment.residenceId,
      (employedByResidence.get(assignment.residenceId) ?? 0) + assignment.count,
    );
  }
  const cityIncomeTotals = new Map<string, { income: number; employees: number }>();
  for (const residence of residentialRows) {
    const employed = employedByResidence.get(residence.id) ?? 0;
    const current = cityIncomeTotals.get(residence.city_id) ?? { income: 0, employees: 0 };
    current.income += (averageIncomes.get(residence.id) ?? 0) * employed;
    current.employees += employed;
    cityIncomeTotals.set(residence.city_id, current);
  }
  const cityAverageSalaries = new Map(
    [...cityIncomeTotals].map(([cityId, totals]) => [
      cityId,
      totals.employees > 0 ? totals.income / totals.employees : 0,
    ]),
  );
  const employmentOffers: ResidenceEmploymentOffer[] = workplaces.flatMap((workplace) => {
    if (
      getResidenceDefinition(workplace.building_type)?.kind === 'residence' &&
      workplace.status !== 'under_construction'
    ) {
      return [];
    }
    const vacancies = Math.max(
      0,
      Math.min(
        workplace.desired_workers,
        getMaxDesiredWorkers(workplace.building_type, workplace.status),
      ) - workplace.employed,
    );
    return vacancies > 0
      ? [{
          cityId: workplace.city_id,
          type: workplace.building_type,
          x: workplace.tile_x,
          y: workplace.tile_y,
          wage: workplace.wage,
          vacancies,
        }]
      : [];
  });
  const appealValues = calculateResidenceAppeals(
    residentialRows.map((row) => ({
      id: row.id,
      cityId: row.city_id,
      type: row.building_type,
      x: row.tile_x + RESIDENCES[row.building_type].width / 2,
      y: row.tile_y + RESIDENCES[row.building_type].height / 2,
      occupants: row.occupants,
      employed: employedByResidence.get(row.id) ?? 0,
      capacity: RESIDENCES[row.building_type].capacity,
      salaryAverage: averageIncomes.get(row.id) ?? 0,
      cityAverageSalary: cityAverageSalaries.get(row.city_id) ?? 0,
      ownerPatrimony: getPlayerTotalPatrimony(ownerPatrimonies, row.created_by),
      constructionAppeal: RESIDENCES[row.building_type].localAppeal,
    })),
    employmentOffers,
  );
  const { rows: productCosts } = await client.query<{
    building_id: string;
    monthly_products_cost: number;
  }>(
    `WITH product_costs AS (
       SELECT building_id, product_id,
              SUM(quantity) FILTER (WHERE consumers IS NOT NULL)
                / NULLIF(SUM(consumers), 0) AS per_person_quantity,
              SUM(spent) FILTER (WHERE consumers IS NOT NULL)
                / NULLIF(SUM(quantity) FILTER (WHERE consumers IS NOT NULL), 0)
                AS average_price
       FROM residence_consumption
       WHERE day >= $1::date - 30 AND day < $1::date
       GROUP BY building_id, product_id
     )
     SELECT building_id,
            COALESCE(SUM(per_person_quantity * average_price), 0)::float8
              AS monthly_products_cost
     FROM product_costs
     GROUP BY building_id`,
    [day],
  );
  const productsCostByResidence = new Map(
    productCosts.map((row) => [row.building_id, row.monthly_products_cost]),
  );
  const candidates = residentialRows.map((row) => {
    const appeal = appealValues.get(row.id);
    if (!appeal) throw new Error(`Não foi possível calcular os apreços da residência ${row.id}.`);
    return {
      id: row.id,
      cityId: row.city_id,
      type: row.building_type,
      rent: row.rent,
      occupants: row.occupants,
      capacity: RESIDENCES[row.building_type].capacity,
      monthlyCost: row.rent + (productsCostByResidence.get(row.id) ?? 0),
      dailyIncome: getResidenceBenefitIncome(
        row.occupants,
        averageIncomes.get(row.id) ?? 0,
        cityAverageSalaries.get(row.city_id) ?? 0,
      ),
      internalAppeal: appeal.internalAppeal,
    };
  });
  const associatedBenefits = new Map(
    candidates.map((candidate) => [
      candidate.id,
      getAssociatedResidenceBenefit({
        rent: candidate.rent,
        monthlyCost: candidate.monthlyCost,
        dailyIncome: candidate.dailyIncome,
        internalAppeal: candidate.internalAppeal,
      }),
    ]),
  );
  const relocations = reallocateOnly
    ? []
    : planResidenceRelocations(candidates, sourceResidenceId);
  const occupantsByResidence = new Map(candidates.map((row) => [row.id, row.occupants]));
  const affectedResidenceIds = new Set<string>();
  for (const relocation of relocations) {
    occupantsByResidence.set(
      relocation.sourceId,
      (occupantsByResidence.get(relocation.sourceId) ?? 0) - relocation.quantity,
    );
    affectedResidenceIds.add(relocation.sourceId);
    occupantsByResidence.set(
      relocation.destinationId,
      (occupantsByResidence.get(relocation.destinationId) ?? 0) + relocation.quantity,
    );
    affectedResidenceIds.add(relocation.destinationId);
  }
  if (relocations.length > 0) {
    const updates = [...affectedResidenceIds].map((id) => ({
      id,
      occupants: occupantsByResidence.get(id) ?? 0,
    }));
    await client.query(
      `UPDATE all_buildings building
       SET occupants = changes.occupants
       FROM UNNEST($1::uuid[], $2::integer[]) AS changes(id, occupants)
       WHERE building.id = changes.id`,
      [updates.map(({ id }) => id), updates.map(({ occupants }) => occupants)],
    );
    const occupantsBefore = new Map(candidates.map((row) => [row.id, row.occupants]));
    for (const { id, occupants } of updates) {
      if (occupants < (occupantsBefore.get(id) ?? occupants)) {
        await limitResidenceJobAssignments(client, id, occupants);
      }
    }
    await client.query(
      `INSERT INTO residence_relocation_log
         (day, source_residence_id, destination_residence_id, quantity,
          associated_source, associated_destination)
       SELECT $1::date, batch.source_id, batch.destination_id, batch.quantity,
              batch.associated_source, batch.associated_destination
       FROM UNNEST(
         $2::uuid[], $3::uuid[], $4::integer[],
         $5::double precision[], $6::double precision[]
       ) AS batch(source_id, destination_id, quantity, associated_source, associated_destination)`,
      [
        day,
        relocations.map((item) => item.sourceId),
        relocations.map((item) => item.destinationId),
        relocations.map((item) => item.quantity),
        relocations.map((item) => item.associatedSource),
        relocations.map((item) => item.associatedDestination),
      ],
    );
  }
  const affectedCityIds = sourceResidenceId
    ? [...new Set(
        candidates
          .filter((candidate) => candidate.id === sourceResidenceId)
          .map(({ cityId }) => cityId),
      )]
    : [...new Set(candidates.map(({ cityId }) => cityId))];
  if (affectedCityIds.length > 0) {
    await reallocateResidentQualifications(client, affectedCityIds, associatedBenefits);
  }
  return relocations;
}

async function reallocateResidentQualificationsForCities(
  client: PoolClient,
  day: string,
  counts: PerformanceEntityCounts,
  cityIds: readonly string[],
): Promise<void> {
  for (const cityId of [...new Set(cityIds)]) {
    const { rows } = await client.query<{ id: string }>(
      `SELECT id
       FROM all_buildings
       WHERE city_id = $1 AND status = 'completed'
         AND building_type = ANY($2::text[])
       ORDER BY id
       LIMIT 1`,
      [cityId, CITY_RESIDENCE_TYPES],
    );
    if (rows[0]) {
      await applyResidenceRelocations(client, day, counts, rows[0].id, true);
    }
  }
}

async function runMonthlyResidenceRelocation(): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const lockStartedAt = performance.now();
    await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
    const lockWaitMs = performance.now() - lockStartedAt;
    const { rows: stateRows } = await client.query<{
      day: string;
      day_of_month: number;
      hour: number;
      last_day: string | null;
    }>(
      `SELECT to_char(world_time AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
              EXTRACT(DAY FROM world_time AT TIME ZONE 'UTC')::int AS day_of_month,
              EXTRACT(HOUR FROM world_time AT TIME ZONE 'UTC')::int AS hour,
              to_char(last_residence_relocation_day, 'YYYY-MM-DD') AS last_day
       FROM world_state WHERE id = 1 FOR UPDATE`,
    );
    const state = stateRows[0];
    if (!state || state.day_of_month !== 7 || state.hour < 3 || state.last_day === state.day) {
      await client.query('ROLLBACK');
      return false;
    }

    const counts = emptyPerformanceCounts();
    return await measurePerformanceStage(
      'mudanças de residência',
      '03:00',
      state.day,
      randomUUID(),
      counts,
      async () => {
        const relocations = await applyResidenceRelocations(client, state.day, counts);
        await client.query(
          'UPDATE world_state SET last_residence_relocation_day = $1 WHERE id = 1',
          [state.day],
        );
        await client.query('COMMIT');
        return relocations.length > 0;
      },
      lockWaitMs,
      false,
      3,
    );
  } catch (error) {
    await client.query('ROLLBACK').catch((rollbackError: unknown) => {
      console.error('Não foi possível reverter as mudanças mensais de residência:', rollbackError);
    });
    throw error;
  } finally {
    client.release();
  }
}

async function limitResidenceJobAssignments(
  client: PoolClient,
  residenceId: string,
  maximumWorkers: number,
): Promise<void> {
  const { rows } = await client.query<{ workplace_id: string; count: number }>(
    'SELECT workplace_id, count FROM job_assignments WHERE residence_id = $1 ORDER BY workplace_id',
    [residenceId],
  );
  let remaining = maximumWorkers;
  for (const assignment of rows) {
    const retained = Math.min(assignment.count, remaining);
    remaining -= retained;
    if (retained === assignment.count) continue;
    if (retained === 0) {
      await client.query(
        'DELETE FROM job_assignments WHERE workplace_id = $1 AND residence_id = $2',
        [assignment.workplace_id, residenceId],
      );
    } else {
      await client.query(
        'UPDATE job_assignments SET count = $3 WHERE workplace_id = $1 AND residence_id = $2',
        [assignment.workplace_id, residenceId, retained],
      );
    }
  }
}

async function runMonthlyPopulationChange(): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const lockStartedAt = performance.now();
    await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
    const lockWaitMs = performance.now() - lockStartedAt;
    const { rows: stateRows } = await client.query<{
      day: string;
      day_of_month: number;
      hour: number;
      last_day: string | null;
    }>(
      `SELECT to_char(world_time AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
              EXTRACT(DAY FROM world_time AT TIME ZONE 'UTC')::int AS day_of_month,
              EXTRACT(HOUR FROM world_time AT TIME ZONE 'UTC')::int AS hour,
              to_char(last_population_change_day, 'YYYY-MM-DD') AS last_day
       FROM world_state WHERE id = 1 FOR UPDATE`,
    );
    const state = stateRows[0];
    if (!state || state.day_of_month !== 7 || state.hour < 3 || state.last_day === state.day) {
      await client.query('ROLLBACK');
      return false;
    }

    const counts = emptyPerformanceCounts();
    return await measurePerformanceStage(
      'crescimento populacional',
      '03:00',
      state.day,
      randomUUID(),
      counts,
      async () => {
        const { rows: cityRows } = await client.query<{
          id: string;
          center_x: number;
          center_y: number;
        }>('SELECT id, center_x, center_y FROM city_assemblies');
        const { rows: residenceRows } = await client.query<{
          id: string;
          city_id: string;
          building_type: ResidenceType;
          status: ResidentialBuilding['status'];
          occupants: number;
          wellbeing: number;
          rent: number;
          active: boolean;
        }>(
          `SELECT id, city_id, building_type, status, occupants, wellbeing, rent::float8 AS rent, active
           FROM all_buildings
          WHERE building_type = ANY($1::text[]) AND active = TRUE`,
          [CITY_RESIDENCE_TYPES],
        );
        const activeResidentsByResidence = await getActiveResidentCounts(client);
        const { rows: workplaceRows } = await client.query<{
          city_id: string;
          building_type: ResidenceType;
          status: ResidentialBuilding['status'];
          desired_workers: number;
          employed: number;
        }>(
          `SELECT building.city_id, building.building_type, building.status,
                  building.desired_workers,
                  COALESCE(SUM(assignment.count), 0)::int AS employed
           FROM all_buildings AS building
           LEFT JOIN job_assignments AS assignment ON assignment.workplace_id = building.id
           WHERE building.city_id IS NOT NULL AND building.active = TRUE
           GROUP BY building.id`,
        );
        Object.assign(counts, getPerformanceEntityCounts(workplaceRows));
        counts.residences = residenceRows.filter(
          (row) => row.status === 'completed' && RESIDENCES[row.building_type].kind === 'residence',
        ).length;

        const workplacesByCity = new Map<string, EmploymentSummaryWorkplace[]>();
        for (const row of workplaceRows) {
          const workplaces = workplacesByCity.get(row.city_id) ?? [];
          workplaces.push({
            type: row.building_type,
            status: row.status,
            wage: 0,
            desiredWorkers: row.desired_workers,
            employed: row.employed,
          });
          workplacesByCity.set(row.city_id, workplaces);
        }
        const activePopulationByCity = new Map<string, number>();
        for (const residence of residenceRows) {
          activePopulationByCity.set(
            residence.city_id,
            (activePopulationByCity.get(residence.city_id) ?? 0) +
              (activeResidentsByResidence.get(residence.id) ?? 0),
          );
        }
        const cities: PopulationCity[] = cityRows.map((city) => {
          const employment = getEmploymentSummary(workplacesByCity.get(city.id) ?? []);
          return {
            id: city.id,
            centerX: city.center_x,
            centerY: city.center_y,
            employed: employment.employed,
            jobOffers: employment.jobOffers,
            activePopulation: activePopulationByCity.get(city.id) ?? 0,
          };
        });
        const residences: PopulationResidence[] = residenceRows
          .filter((residence) => residence.active)
          .map((residence) => ({
          id: residence.id,
          cityId: residence.city_id,
          type: residence.building_type,
          status: residence.status,
          occupants: residence.occupants,
          wellbeing: residence.wellbeing,
          rent: residence.rent,
        }));
        const previousOccupantsByResidence = new Map(
          residenceRows.map((residence) => [residence.id, residence.occupants]),
        );
        const plan = planMonthlyPopulationChange(cities, residences);
        let changed = false;

        if (plan.occupantsByResidence.size > 0) {
          const updates = [...plan.occupantsByResidence.entries()];
          await client.query(
            `UPDATE all_buildings AS building
             SET occupants = changes.occupants
             FROM UNNEST($1::uuid[], $2::integer[]) AS changes(id, occupants)
             WHERE building.id = changes.id`,
            [updates.map(([id]) => id), updates.map(([, occupants]) => occupants)],
          );
          const cityIdsByResidence = new Map(
            residenceRows.map((residence) => [residence.id, residence.city_id]),
          );
          const departuresByCity = new Map<string, number>();
          for (const [residenceId, occupants] of updates) {
            const previousOccupants = previousOccupantsByResidence.get(residenceId) ?? occupants;
            const change = occupants - previousOccupants;
            if (change > 0) {
              await addNewResidentsToResidence(client, residenceId, change, 'dependent');
            } else if (change < 0) {
              const cityId = cityIdsByResidence.get(residenceId);
              if (!cityId) throw new Error(`Não foi possível localizar a cidade da residência ${residenceId}.`);
              departuresByCity.set(
                cityId,
                (departuresByCity.get(cityId) ?? 0) - change,
              );
              await limitResidenceJobAssignments(client, residenceId, occupants);
            }
          }
          for (const [cityId, departures] of departuresByCity) {
            await removeOrdinaryResidentsFromCity(client, cityId, departures);
          }
          changed = true;
        }

        const founderCities = await ensureInitialExtraordinaryResidents(client);
        if (founderCities.length > 0) changed = true;
        const { rowCount: updatedCityCount } = await client.query(
          `UPDATE city_assemblies AS city
           SET population_change_last_month = changes.amount
           FROM UNNEST($1::uuid[], $2::integer[]) AS changes(id, amount)
           WHERE city.id = changes.id
             AND city.population_change_last_month IS DISTINCT FROM changes.amount`,
          [
            cityRows.map((city) => city.id),
            cityRows.map((city) =>
              (plan.populationChangeByCity.get(city.id) ?? 0) +
              (founderCities.includes(city.id) ? 1 : 0),
            ),
          ],
        );
        if ((updatedCityCount ?? 0) > 0) changed = true;
        if (await enforceCityRentCeilings(client)) changed = true;
        await client.query(
          'UPDATE world_state SET last_population_change_day = $1 WHERE id = 1',
          [state.day],
        );
        await client.query('COMMIT');
        return changed;
      },
      lockWaitMs,
      false,
      3,
    );
  } catch (error) {
    await client.query('ROLLBACK').catch((rollbackError: unknown) => {
      console.error('Não foi possível reverter a variação mensal da população:', rollbackError);
    });
    throw error;
  } finally {
    client.release();
  }
}

async function logWarehouseDemand(
  client: { query: (text: string, values: unknown[]) => Promise<unknown> },
  warehouseId: string,
  day: string,
  demand: number,
) {
  if (demand <= 0) return;
  await client.query(
    `INSERT INTO warehouse_demand (building_id, day, demand) VALUES ($1, $2, $3)
     ON CONFLICT (building_id, day) DO UPDATE SET demand = warehouse_demand.demand + $3`,
    [warehouseId, day, demand],
  );
}

async function logWarehouseDemandBatch(
  client: { query: (text: string, values: unknown[]) => Promise<unknown> },
  entries: { warehouseId: string; day: string; demand: number }[],
) {
  const positiveEntries = entries.filter((entry) => entry.demand > 0);
  if (positiveEntries.length === 0) return;
  await client.query(
    `INSERT INTO warehouse_demand (building_id, day, demand)
     SELECT batch.building_id, batch.day, batch.demand
     FROM UNNEST($1::uuid[], $2::date[], $3::double precision[])
       AS batch(building_id, day, demand)
     ON CONFLICT (building_id, day) DO UPDATE
     SET demand = warehouse_demand.demand + EXCLUDED.demand`,
    [
      positiveEntries.map((entry) => entry.warehouseId),
      positiveEntries.map((entry) => entry.day),
      positiveEntries.map((entry) => entry.demand),
    ],
  );
}

interface ManualWarehouseTransferQuote {
  maxQuantity: number;
  workPoints: number;
  destinationStock: number;
  destinationCapacity: number | null;
  sourceWarehouseStock: number;
  sourceGalpaoStocks: { buildingId: string; quantity: number }[];
  destinationColumn:
    | 'stock'
    | 'tool_stock'
    | 'wood_stock'
    | 'iron_stock'
    | 'charcoal_stock'
    | 'sugarcane_stock'
    | 'input_stock'
    | null;
  destinationType: ResidenceType;
  day: string;
}

type ManualWarehouseTransferQuoteResult =
  | { error: string }
  | { quote: ManualWarehouseTransferQuote };

type ManualTransferFailureReason =
  | 'concurrent_change'
  | 'database_constraint'
  | 'database_unavailable'
  | 'unexpected_failure';

function getManualTransferFailureReason(error: unknown): ManualTransferFailureReason {
  const code =
    typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string'
      ? error.code
      : '';
  if (['40001', '40P01', '55P03'].includes(code)) return 'concurrent_change';
  if (code.startsWith('23')) return 'database_constraint';
  if (code.startsWith('08') || ['57P01', '57P02', '57P03'].includes(code)) {
    return 'database_unavailable';
  }
  return 'unexpected_failure';
}

async function getManualWarehouseTransferQuote(
  client: PoolClient,
  userId: string,
  sourceId: string,
  destinationId: string,
  productId: string,
): Promise<ManualWarehouseTransferQuoteResult> {
  const product = PRODUCTS.find((item) => item.id === productId);
  if (!product) return { error: 'invalid_product' };
  if (sourceId === destinationId) return { error: 'same_transfer_building' };

  const { rows: buildings } = await client.query<{
    id: string;
    building_type: ResidenceType;
    created_by: string;
    status: string;
    active: boolean;
    tile_x: number;
    tile_y: number;
    work_hours_per_day: number;
    stock: number;
    stock_levels: StockLevels;
    tool_stock: number;
    wood_stock: number;
    iron_stock: number;
    charcoal_stock: number;
    sugarcane_stock: number;
    selected_input_product_id: string | null;
    selected_stock_product_id: string | null;
  }>(
    `SELECT id, building_type, created_by, status, active, tile_x, tile_y, work_hours_per_day,
            stock, stock_levels, tool_stock, wood_stock, iron_stock, charcoal_stock, sugarcane_stock,
            selected_input_product_id, selected_stock_product_id
     FROM all_buildings
     WHERE id = ANY($1::uuid[])
     ORDER BY id
     FOR UPDATE`,
    [[sourceId, destinationId]],
  );
  const source = buildings.find((building) => building.id === sourceId);
  const destination = buildings.find((building) => building.id === destinationId);
  if (!source || !destination) return { error: 'transfer_building_not_found' };
  if (source.created_by !== userId || destination.created_by !== userId) {
    return { error: 'transfer_building_not_owned' };
  }
  if (!source.active) return { error: 'transfer_source_inactive' };
  if (!destination.active) return { error: 'transfer_destination_inactive' };
  if (!isStorageBuilding(source.building_type) || source.status !== 'completed') {
    return { error: 'transfer_source_not_warehouse' };
  }
  if (!canStoreProduct(source.building_type, productId)) {
    return { error: 'transfer_product_not_storable' };
  }
  if (destination.status !== 'completed') return { error: 'transfer_destination_not_completed' };
  if (
    !isWithinLinkRadius(
      { type: source.building_type, x: source.tile_x, y: source.tile_y },
      { type: destination.building_type, x: destination.tile_x, y: destination.tile_y },
    )
  ) {
    return { error: 'transfer_out_of_range' };
  }

  const { rows: [world] } = await client.query<{ day: string }>(
    `SELECT to_char(world_time AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day
     FROM world_state WHERE id = 1`,
  );
  if (!world) return { error: 'world_unavailable' };
  const averageTechniques = await loadAverageWorkerTechniques(client, [sourceId]);
  const { rows: [workforce] } = await client.query<{ workers: number; demand: number }>(
    `SELECT
       COALESCE((SELECT SUM(count) FROM job_assignments WHERE workplace_id = $1), 0)::int AS workers,
       COALESCE((SELECT demand FROM warehouse_demand WHERE building_id = $1 AND day = $2::date), 0) AS demand`,
    [sourceId, world.day],
  );
  const availableWorkPoints = Math.max(
    0,
    (workforce?.workers ?? 0) *
      getDailyWorkPoints(
        source.work_hours_per_day,
        RESIDENCE_STATS.health,
        averageTechniques.get(sourceId) ?? 10,
      ) -
      (workforce?.demand ?? 0),
  );

  const { rows: sourceStockRows } = await client.query<{ quantity: number }>(
    `SELECT GREATEST(stock.quantity - COALESCE(reserved.quantity, 0), 0)::int AS quantity
     FROM warehouse_stock stock
     LEFT JOIN LATERAL (
       SELECT COALESCE(SUM(reservation.quantity), 0)::int AS quantity
       FROM export_import_offer_reservations reservation
       JOIN export_import_offers offer
         ON offer.id = reservation.offer_id
        AND offer.status = 'open' AND offer.remaining_quantity > 0
       WHERE reservation.source_building_id = stock.building_id
         AND offer.product_id = stock.product_id
     ) reserved ON TRUE
     WHERE stock.building_id = $1 AND stock.product_id = $2
     FOR UPDATE OF stock`,
    [sourceId, productId],
  );
  const { rows: sourceSettings } = await client.query<{ minimum_stock: number }>(
    `SELECT minimum_stock FROM warehouse_product_settings
     WHERE building_id = $1 AND product_id = $2 FOR UPDATE`,
    [sourceId, productId],
  );
  const sourceWarehouseStock = sourceStockRows[0]?.quantity ?? 0;
  const sourceMinimumStock = sourceSettings[0]?.minimum_stock ?? 0;
  const sourceGalpaoStocks: { buildingId: string; quantity: number }[] = [];
  let totalGalpaoStock = 0;
  if (source.building_type === 'warehouse' && canStoreProduct('galpao', productId)) {
    const { rows: galpaoRows } = await client.query<{
      id: string;
      tile_x: number;
      tile_y: number;
      quantity: number;
    }>(
      `SELECT galpao.id, galpao.tile_x, galpao.tile_y,
              GREATEST(COALESCE(stock.quantity, 0) - COALESCE(reserved.quantity, 0), 0)::int AS quantity
       FROM building_warehouse_links link
       JOIN all_buildings galpao
         ON galpao.id = link.building_id
        AND galpao.building_type = 'galpao'
        AND galpao.status = 'completed'
        AND galpao.created_by = $3
       LEFT JOIN building_input_stock stock
         ON stock.building_id = galpao.id AND stock.product_id = $2
       LEFT JOIN LATERAL (
         SELECT COALESCE(SUM(reservation.quantity), 0)::int AS quantity
         FROM export_import_offer_reservations reservation
         JOIN export_import_offers offer
           ON offer.id = reservation.offer_id
          AND offer.status = 'open' AND offer.remaining_quantity > 0
         WHERE reservation.source_building_id = galpao.id
           AND offer.product_id = $2
       ) reserved ON TRUE
       WHERE link.warehouse_id = $1
       ORDER BY galpao.id
       FOR UPDATE OF galpao`,
      [sourceId, productId, userId],
    );
    for (const galpao of galpaoRows) {
      totalGalpaoStock += galpao.quantity;
      const routeDistance =
        getBuildingDistance(
          { type: 'galpao', x: galpao.tile_x, y: galpao.tile_y },
          { type: source.building_type, x: source.tile_x, y: source.tile_y },
        ) +
        getBuildingDistance(
          { type: source.building_type, x: source.tile_x, y: source.tile_y },
          { type: destination.building_type, x: destination.tile_x, y: destination.tile_y },
        );
      if (routeDistance <= LINK_RADIUS) {
        sourceGalpaoStocks.push({ buildingId: galpao.id, quantity: galpao.quantity });
      }
    }
  }
  const routeAvailableStock =
    sourceWarehouseStock + sourceGalpaoStocks.reduce((total, item) => total + item.quantity, 0);
  const availableSourceStock = Math.min(
    routeAvailableStock,
    Math.max(0, sourceWarehouseStock + totalGalpaoStock - sourceMinimumStock),
  );
  let destinationStock = 0;
  let destinationCapacity: number | null = 0;
  let destinationFreeCapacity = 0;
  let destinationColumn: ManualWarehouseTransferQuote['destinationColumn'] = null;

  if (isStorageBuilding(destination.building_type)) {
    if (!canStoreProduct(destination.building_type, productId)) {
      return { error: 'transfer_product_not_storable' };
    }
    const { rows: destinationInventory } = await client.query<{ product_id: string; quantity: number }>(
      `SELECT product_id, quantity FROM warehouse_stock WHERE building_id = $1 FOR UPDATE`,
      [destinationId],
    );
    destinationStock =
      destinationInventory.find((item) => item.product_id === productId)?.quantity ?? 0;
    const destinationUsedM3 = destinationInventory.reduce((total, item) => {
      const definition = PRODUCTS.find((entry) => entry.id === item.product_id);
      return total + item.quantity * (definition?.volumeM3 ?? 0);
    }, 0);
    const { rows: [destinationSetting] } = await client.query<{ maximum_stock: number | null }>(
      `SELECT maximum_stock FROM warehouse_product_settings
       WHERE building_id = $1 AND product_id = $2 FOR UPDATE`,
      [destinationId, productId],
    );
    destinationCapacity = destinationSetting?.maximum_stock ?? null;
    const configuredSpace = destinationCapacity === null
      ? Number.POSITIVE_INFINITY
      : Math.max(0, destinationCapacity - destinationStock);
    const physicalSpace = Math.max(
      0,
      Math.floor(
        ((RESIDENCES[destination.building_type].storageCapacityM3 ?? 0) - destinationUsedM3) /
          product.volumeM3 +
          1e-9,
      ),
    );
    destinationFreeCapacity = Math.min(configuredSpace, physicalSpace);
  } else {
    const definition = getResidenceDefinition(destination.building_type);
    if (!definition) return { error: 'transfer_product_not_storable' };
    if (
      getSelectedOutputProductId(
        destination.building_type,
        destination.selected_stock_product_id,
      ) === productId &&
      ((definition.stockCapacity ?? 0) > 0 || definition.selectableOutputProducts?.[productId])
    ) {
      destinationStock = destination.stock;
      destinationCapacity = getStockCapacity(
        definition,
        'stock',
        destination.stock_levels,
        destination.selected_stock_product_id,
      );
      destinationColumn = 'stock';
    } else if (productId === 'tools' && (definition.toolCapacity ?? 0) > 0) {
      destinationStock = destination.tool_stock;
      destinationCapacity = getStockCapacity(definition, 'tools', destination.stock_levels);
      destinationColumn = 'tool_stock';
    } else if (productId === 'wood' && (definition.woodCapacity ?? 0) > 0) {
      destinationStock = destination.wood_stock;
      destinationCapacity = getStockCapacity(definition, 'wood', destination.stock_levels);
      destinationColumn = 'wood_stock';
    } else if (productId === 'iron' && (definition.ironCapacity ?? 0) > 0) {
      destinationStock = destination.iron_stock;
      destinationCapacity = getStockCapacity(definition, 'iron', destination.stock_levels);
      destinationColumn = 'iron_stock';
    } else if (productId === 'charcoal' && (definition.charcoalCapacity ?? 0) > 0) {
      destinationStock = destination.charcoal_stock;
      destinationCapacity = getStockCapacity(definition, 'charcoal', destination.stock_levels);
      destinationColumn = 'charcoal_stock';
    } else if (productId === 'sugarcane' && (definition.sugarcaneCapacity ?? 0) > 0) {
      destinationStock = destination.sugarcane_stock;
      destinationCapacity = getStockCapacity(definition, 'sugarcane', destination.stock_levels);
      destinationColumn = 'sugarcane_stock';
    } else if (
      definition.inputCapacities?.[productId] !== undefined &&
      (!definition.selectableInputProductIds ||
        destination.selected_input_product_id === productId)
    ) {
      const { rows: inputStocks } = await client.query<{ quantity: number }>(
        `SELECT quantity FROM building_input_stock
         WHERE building_id = $1 AND product_id = $2 FOR UPDATE`,
        [destinationId, productId],
      );
      destinationStock = inputStocks[0]?.quantity ?? 0;
      destinationCapacity = getStockCapacity(
        definition,
        `input:${productId}`,
        destination.stock_levels,
      );
      destinationColumn = 'input_stock';
    } else {
      return { error: 'transfer_product_not_storable' };
    }
    destinationFreeCapacity = Math.max(0, destinationCapacity - destinationStock);
  }

  return {
    quote: {
      maxQuantity: getMaxManualTransferQuantity({
        productId,
        sourceStock: availableSourceStock,
        sourceMinimumStock: 0,
        destinationFreeCapacity,
        availableWorkPoints,
      }),
      workPoints: availableWorkPoints,
      destinationStock,
      destinationCapacity,
      sourceWarehouseStock,
      sourceGalpaoStocks,
      destinationColumn,
      destinationType: destination.building_type,
      day: world.day,
    },
  };
}

interface WarehouseTradeBuildingRow {
  id: string;
  created_by: string;
  municipality_mayor_id: string | null;
  building_type: ResidenceType;
  tile_x: number;
  tile_y: number;
  work_hours_per_day: number;
  workers: number;
}

function mapAverageWorkerTechniques(
  rows: readonly {
    workplace_id: string;
    count: number;
    residence_wellbeing: number | null;
    temporary_worker_technique?: number | null;
  }[],
): Map<string, number> {
  const workersByWorkplace = new Map<string, { technique: number; count: number }[]>();
  for (const row of rows) {
    const workers = workersByWorkplace.get(row.workplace_id) ?? [];
    workers.push({
      technique: row.temporary_worker_technique ??
        getWorkerTechnique(row.residence_wellbeing ?? 0),
      count: row.count,
    });
    workersByWorkplace.set(row.workplace_id, workers);
  }
  return new Map(
    [...workersByWorkplace].flatMap(([workplaceId, workers]) => {
      const technique = getAverageWorkerTechnique(workers);
      return technique === null ? [] : [[workplaceId, technique] as const];
    }),
  );
}

async function loadAverageWorkerTechniques(
  client: PoolClient,
  workplaceIds: readonly string[],
): Promise<Map<string, number>> {
  if (workplaceIds.length === 0) return new Map();
  const { rows } = await client.query<{
    workplace_id: string;
    count: number;
    residence_wellbeing: number | null;
    temporary_worker_technique: number | null;
  }>(
    `SELECT assignments.workplace_id, assignments.count,
            residence.wellbeing::float8 AS residence_wellbeing,
            assignments.temporary_worker_technique::float8 AS temporary_worker_technique
     FROM job_assignments assignments
     LEFT JOIN all_buildings residence ON residence.id = assignments.residence_id
     WHERE assignments.workplace_id = ANY($1::uuid[])`,
    [workplaceIds],
  );
  return mapAverageWorkerTechniques(rows);
}

interface WarehouseTradeStockRow {
  building_id: string;
  product_id: string;
  quantity: number;
}

interface WarehouseTradeExtensionStockRow {
  warehouse_id: string;
  building_id: string;
  tile_x: number;
  tile_y: number;
  product_id: string;
  quantity: number;
}

interface WarehouseTradeSettingRow {
  building_id: string;
  product_id: string;
  minimum_stock: number;
  maximum_stock: number | null;
  price: number;
  mode: 'sell' | 'buy';
}

function mapWarehouseTradeWarehouses(
  buildings: WarehouseTradeBuildingRow[],
  stockRows: WarehouseTradeStockRow[],
  settingRows: WarehouseTradeSettingRow[],
  averageTechniques: ReadonlyMap<string, number>,
  workPointsSpentByWarehouse: ReadonlyMap<string, number> = new Map(),
  extensionStockRows: WarehouseTradeExtensionStockRow[] = [],
): TradeWarehouse[] {
  const stockByBuilding = new Map<string, Map<string, number>>();
  const extensionStockByWarehouse = new Map<string, Map<string, WarehouseExtensionStock>>();
  const settingsByBuilding = new Map<
    string,
    Map<string, { minimumStock: number; maximumStock: number | null; price: number; mode: 'sell' | 'buy' }>
  >();

  for (const building of buildings) {
    stockByBuilding.set(building.id, new Map());
    extensionStockByWarehouse.set(building.id, new Map());
    settingsByBuilding.set(building.id, new Map());
  }
  for (const item of stockRows) {
    const stock = stockByBuilding.get(item.building_id);
    if (!stock) throw new Error('O estoque consultado pertence a um armazém desconhecido.');
    stock.set(item.product_id, item.quantity);
  }
  for (const item of extensionStockRows) {
    const extensions = extensionStockByWarehouse.get(item.warehouse_id);
    if (!extensions) {
      throw new Error('O estoque de extensão consultado pertence a um armazém desconhecido.');
    }
    let extension = extensions.get(item.building_id);
    if (!extension) {
      extension = {
        buildingId: item.building_id,
        type: 'galpao',
        x: item.tile_x,
        y: item.tile_y,
        stock: new Map(),
      };
      extensions.set(item.building_id, extension);
    }
    extension.stock.set(item.product_id, item.quantity);
  }
  for (const item of settingRows) {
    const settings = settingsByBuilding.get(item.building_id);
    if (!settings) throw new Error('A configuração consultada pertence a um armazém desconhecido.');
    settings.set(item.product_id, {
      minimumStock: item.minimum_stock,
      maximumStock: item.maximum_stock,
      price: item.price,
      mode: item.mode,
    });
  }

  return buildings.map((building) => {
    const stock = stockByBuilding.get(building.id);
    const settings = settingsByBuilding.get(building.id);
    if (!stock || !settings) throw new Error('Não foi possível montar os dados do armazém.');
    const dailyWorkPoints =
      building.workers *
      getDailyWorkPoints(
        building.work_hours_per_day,
        RESIDENCE_STATS.health,
        averageTechniques.get(building.id) ?? 10,
      );
    return {
      id: building.id,
      ownerId: building.created_by,
      ...(building.municipality_mayor_id
        ? { municipalityMayorId: building.municipality_mayor_id }
        : {}),
      type: building.building_type,
      x: building.tile_x,
      y: building.tile_y,
      capacityM3: RESIDENCES[building.building_type].storageCapacityM3 ?? 0,
      workPoints: getWarehouseTradeWorkPointBudget(
        dailyWorkPoints,
        workPointsSpentByWarehouse.get(building.id) ?? 0,
      ),
      stock,
      extensionStocks: [...(extensionStockByWarehouse.get(building.id)?.values() ?? [])],
      settings,
    };
  });
}

async function loadWarehouseDemandByDay(
  client: PoolClient,
  warehouseIds: readonly string[],
  day: string,
): Promise<Map<string, number>> {
  if (warehouseIds.length === 0) return new Map();
  const { rows } = await client.query<{ building_id: string; demand: number }>(
    `SELECT building_id::text, demand::float8 AS demand
     FROM warehouse_demand
     WHERE building_id = ANY($1::uuid[]) AND day = $2::date`,
    [warehouseIds, day],
  );
  return new Map(rows.map((row) => [row.building_id, row.demand]));
}

async function applyWarehouseTrades(
  client: PoolClient,
  trades: WarehouseTrade[],
  ownerOf: Map<string, string>,
  day: string,
): Promise<void> {
  for (const trade of trades) {
    const buyer = ownerOf.get(trade.buyerId);
    const seller = ownerOf.get(trade.sellerId);
    if (!buyer || !seller) throw new Error('Uma troca de armazém não tem comprador ou vendedor válido.');

    const cost = roundCurrency(trade.quantity * trade.price);
    await client.query(
      `INSERT INTO warehouse_trade_history
         (day, buyer_id, seller_id, product_id, quantity, unit_price)
       VALUES ($1::date, $2, $3, $4, $5, $6)`,
      [day, trade.buyerId, trade.sellerId, trade.productId, trade.quantity, trade.price],
    );
    const extensionWithdrawals = trade.extensionWithdrawals ?? [];
    const extensionQuantity = extensionWithdrawals.reduce(
      (total, withdrawal) => total + withdrawal.quantity,
      0,
    );
    const warehouseQuantity = trade.quantity - extensionQuantity;
    if (warehouseQuantity < 0) {
      throw new Error('Uma venda do Galpão excedeu a quantidade negociada.');
    }
    if (warehouseQuantity > 0) {
      const { rowCount } = await client.query(
        `UPDATE warehouse_stock
         SET quantity = quantity - $3
         WHERE building_id = $1 AND product_id = $2 AND quantity >= $3`,
        [trade.sellerId, trade.productId, warehouseQuantity],
      );
      if (rowCount !== 1) throw new Error('O estoque do armazém mudou durante a venda.');
    }
    for (const withdrawal of extensionWithdrawals) {
      const { rowCount } = await client.query(
        `UPDATE building_input_stock AS stock
         SET quantity = stock.quantity - $4
         FROM building_warehouse_links link
         JOIN all_buildings galpao
           ON galpao.id = link.building_id
          AND galpao.building_type = 'galpao'
          AND galpao.status = 'completed'
         WHERE link.warehouse_id = $1
           AND link.building_id = $2
           AND stock.building_id = link.building_id
           AND stock.product_id = $3
           AND stock.quantity >= $4`,
        [trade.sellerId, withdrawal.buildingId, trade.productId, withdrawal.quantity],
      );
      if (rowCount !== 1) throw new Error('O estoque do Galpão mudou durante a venda.');
    }
    await client.query(
      `INSERT INTO warehouse_stock (building_id, product_id, quantity) VALUES ($1, $2, $3)
       ON CONFLICT (building_id, product_id) DO UPDATE SET quantity = warehouse_stock.quantity + $3`,
      [trade.buyerId, trade.productId, trade.quantity],
    );
    for (const [userId, delta] of [
      [buyer, -cost],
      [seller, cost],
    ] as const) {
      await client.query(
        `INSERT INTO player_wallets (user_id, balance) VALUES ($1, $3::numeric + $2::numeric)
         ON CONFLICT (user_id) DO UPDATE SET balance = player_wallets.balance + $2::numeric`,
        [userId, delta, STARTING_BALANCE],
      );
    }
    await logWarehouseDemand(
      client,
      trade.buyerId,
      day,
      getTransportDemand(trade.productId, trade.quantity),
    );
  }
}

async function limitJobAssignments(
  client: PoolClient,
  workplaceId: string,
  maximumWorkers: number,
): Promise<void> {
  const { rows } = await client.query<{
    residence_id: string | null;
    temporary_city_id: string | null;
    count: number;
  }>(
    `SELECT residence_id, temporary_city_id, count
     FROM job_assignments
     WHERE workplace_id = $1
     ORDER BY residence_id NULLS LAST, temporary_city_id`,
    [workplaceId],
  );
  let remaining = maximumWorkers;
  for (const assignment of rows) {
    const retained = Math.min(assignment.count, remaining);
    remaining -= retained;
    if (retained === assignment.count) continue;
    if (retained === 0) {
      await client.query(
        `DELETE FROM job_assignments
         WHERE workplace_id = $1
           AND residence_id IS NOT DISTINCT FROM $2::uuid
           AND temporary_city_id IS NOT DISTINCT FROM $3::uuid`,
        [workplaceId, assignment.residence_id, assignment.temporary_city_id],
      );
    } else {
      await client.query(
        `UPDATE job_assignments SET count = $4
         WHERE workplace_id = $1
           AND residence_id IS NOT DISTINCT FROM $2::uuid
           AND temporary_city_id IS NOT DISTINCT FROM $3::uuid`,
        [workplaceId, assignment.residence_id, assignment.temporary_city_id, retained],
      );
    }
  }
}

async function assignIntermittentConstructionWorkers(
  client: PoolClient,
  buildingId: string,
): Promise<number> {
  const { rows: stateRows } = await client.query<{
    day: string;
    status: ResidentialBuilding['status'];
    active: boolean;
    city_id: string;
    intermittent_hires_today: number;
    intermittent_unemployed_pool_today: number;
    intermittent_temporary_pool_today: number;
    intermittent_temporary_pool_initialized: boolean;
    intermittent_unemployed_pool_initialized: boolean;
    intermittent_hiring_day: string | null;
  }>(
    `SELECT to_char(world.world_time AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
            building.status, building.active, building.city_id,
            building.intermittent_hires_today,
            building.intermittent_unemployed_pool_today,
            building.intermittent_temporary_pool_today,
            building.intermittent_temporary_pool_initialized,
            building.intermittent_unemployed_pool_initialized,
            to_char(building.intermittent_hiring_day, 'YYYY-MM-DD') AS intermittent_hiring_day
     FROM all_buildings building
     CROSS JOIN world_state world
     WHERE building.id = $1 AND world.id = 1
     FOR UPDATE OF building`,
    [buildingId],
  );
  const targetRow = stateRows[0];
  if (!targetRow) throw new Error(`A obra ${buildingId} não foi encontrada para contratação.`);
  const isSameHiringDay = targetRow.intermittent_hiring_day === targetRow.day;
  const currentHires = isSameHiringDay
    ? targetRow.intermittent_hires_today
    : 0;
  const dailyUnemployedPool = isSameHiringDay
    ? targetRow.intermittent_unemployed_pool_today
    : 0;
  const dailyTemporaryPool = isSameHiringDay
    ? targetRow.intermittent_temporary_pool_today
    : 0;
  const poolSnapshotInitialized =
    isSameHiringDay && targetRow.intermittent_unemployed_pool_initialized;
  const temporaryPoolSnapshotInitialized =
    isSameHiringDay && targetRow.intermittent_temporary_pool_initialized;
  if (!isSameHiringDay) {
    await client.query(
      `UPDATE all_buildings
       SET intermittent_hires_today = 0,
           intermittent_unemployed_pool_today = 0,
           intermittent_temporary_pool_today = 0,
       intermittent_temporary_pool_initialized = FALSE,
           intermittent_unemployed_pool_initialized = FALSE,
           intermittent_hiring_day = $2::date
       WHERE id = $1`,
      [buildingId, targetRow.day],
    );
  }
  if (!targetRow.active || targetRow.status !== 'under_construction') return 0;

  const { rows: buildingRows } = await client.query<
    ResidentialBuildingRow & { created_by: string }
  >(
    `SELECT ${ALL_BUILDING_COLUMNS}, created_by
     FROM all_buildings
     WHERE city_id = $1 AND active = TRUE`,
    [targetRow.city_id],
  );
  const buildings = buildingRows.map((row) => ({
    ...mapResidentialBuilding(row),
    ownerId: row.created_by,
  }));
  const target = buildings.find((building) => building.id === buildingId);
  if (!target) throw new Error(`A obra ${buildingId} não foi carregada para contratação.`);

  const cityResidences = buildings.filter(
    (building) =>
      building.status === 'completed' &&
      building.occupants > 0 &&
      getResidenceDefinition(building.type)?.kind === 'residence',
  );
  const fixedResidentWorkplaceIds = getFixedResidentWorkplaceIds(cityResidences);
  const activeResidentsByResidence = await getActiveResidentCounts(client, targetRow.city_id);
  const { rows: assignmentRows } = cityResidences.length > 0
    ? await client.query<{ residence_id: string; employed: number }>(
        `SELECT residence_id, SUM(count)::int AS employed
         FROM job_assignments
         WHERE residence_id = ANY($1::uuid[])
         GROUP BY residence_id`,
        [cityResidences.map((residence) => residence.id)],
      )
    : { rows: [] };
  const employedByResidence = new Map(
    assignmentRows.map((row) => [row.residence_id, row.employed]),
  );
  const { rows: extraordinaryRows } = await client.query<{
    id: string;
    residence_id: string;
    qualification: number;
  }>(
    `SELECT id, residence_id, qualification::float8 AS qualification
     FROM extraordinary_residents
     WHERE city_id = $1 AND status = 'active' AND workplace_id IS NULL
     ORDER BY qualification DESC, id`,
    [targetRow.city_id],
  );
  const { rows: qualificationRows } = await client.query<{
    residence_id: string;
    average_qualification: number;
  }>(
    `SELECT residence_id,
            (SUM(people * average_qualification) / NULLIF(SUM(people), 0))::float8
              AS average_qualification
     FROM resident_population_groups
     WHERE status = 'active'
       AND residence_id = ANY($1::uuid[])
     GROUP BY residence_id`,
    [cityResidences.map((residence) => residence.id)],
  );
  const qualificationByResidence = new Map(
    qualificationRows.map((row) => [row.residence_id, row.average_qualification]),
  );
  const extraordinaryByResidence = new Map<string, typeof extraordinaryRows>();
  for (const worker of extraordinaryRows) {
    const workers = extraordinaryByResidence.get(worker.residence_id) ?? [];
    workers.push(worker);
    extraordinaryByResidence.set(worker.residence_id, workers);
  }

  const ownerPatrimonies = await getPlayerTotalPatrimonies(
    client,
    buildings.map((building) => building.ownerId),
  );
  const temporaryWorkerPools = await getTemporaryWorkerPools(
    client,
    [target.cityId],
    ownerPatrimonies,
  );
  const temporaryPool = temporaryWorkerPools.get(target.cityId);
  if (!temporaryPool) {
    throw new Error(`O pool temporário da cidade ${target.cityId} não foi carregado.`);
  }
  const employmentOffers = buildings.flatMap((building) => {
    if (
      !building.active ||
      (getResidenceDefinition(building.type)?.kind === 'residence' &&
        building.status !== 'under_construction')
    ) return [];
    const vacancies = Math.max(
      0,
      Math.min(
        building.desiredWorkers,
        getMaxDesiredWorkers(building.type, building.status),
      ) - building.employed,
    );
    return vacancies > 0
      ? [{
          cityId: building.cityId,
          type: building.type,
          x: building.x,
          y: building.y,
          wage: building.wage,
          vacancies,
        }]
      : [];
  });
  const regionalAverageWage = getWeightedAverageOfferedWage(target, employmentOffers);
  const { rows: targetAssignmentRows } = await client.query<{ employed: number }>(
    `SELECT COALESCE(SUM(count), 0)::int AS employed
     FROM job_assignments
     WHERE workplace_id = $1`,
    [buildingId],
  );
  const currentEmployees = targetAssignmentRows[0]?.employed ?? 0;
  const vacancyCount = Math.max(
    0,
    Math.min(
      target.desiredWorkers,
      getMaxDesiredWorkers(target.type, target.status),
    ) - currentEmployees,
  );

  const candidateHomes = cityResidences
    .filter(
      (home) =>
        !fixedResidentWorkplaceIds.has(home.id) &&
        isWithinWorkerSearchRadius(
          { type: target.type, x: target.x, y: target.y },
          { type: home.type, x: home.x, y: home.y },
        ),
    )
    .map((home) => {
      const extraordinaryWorkers = extraordinaryByResidence.get(home.id) ?? [];
      const activeResidents = activeResidentsByResidence.get(home.id) ?? 0;
      const assignedWorkers = employedByResidence.get(home.id) ?? 0;
      const ordinaryWorkers = Math.max(
        0,
        activeResidents - assignedWorkers - extraordinaryWorkers.length,
      );
      return { home, ordinaryWorkers, extraordinaryWorkers };
    });
  const unemployedWorkers = candidateHomes.reduce(
    (total, candidate) =>
      total + candidate.ordinaryWorkers + candidate.extraordinaryWorkers.length,
    0,
  );
  const canHireTemporaryWorkers = temporaryPool.eligiblePlayerIds.has(target.ownerId);
  const temporaryPoolSnapshot = temporaryPoolSnapshotInitialized
    ? dailyTemporaryPool
    : canHireTemporaryWorkers
      ? temporaryPool.available
      : 0;
  const regularPoolSnapshot = poolSnapshotInitialized
    ? Math.max(0, dailyUnemployedPool - dailyTemporaryPool)
    : unemployedWorkers;
  const unemployedPool = regularPoolSnapshot + temporaryPoolSnapshot;
  if (
    !poolSnapshotInitialized ||
    !temporaryPoolSnapshotInitialized ||
    unemployedPool !== dailyUnemployedPool ||
    temporaryPoolSnapshot !== dailyTemporaryPool
  ) {
    await client.query(
      `UPDATE all_buildings
       SET intermittent_unemployed_pool_today = $2,
           intermittent_temporary_pool_today = $3,
           intermittent_temporary_pool_initialized = TRUE,
           intermittent_unemployed_pool_initialized = TRUE
       WHERE id = $1`,
      [buildingId, unemployedPool, temporaryPoolSnapshot],
    );
  }
  const immediateHireLimit = getImmediateConstructionHireCount(
    unemployedPool,
    currentHires,
    target.wage,
    regionalAverageWage,
    vacancyCount,
  );
  if (immediateHireLimit === 0) return 0;

  const qualifiedExtraordinaryCandidates = candidateHomes.flatMap(({ home, extraordinaryWorkers }) =>
    extraordinaryWorkers
      .filter(
        (worker) =>
          getWorkerTechnique(home.wellbeing) >= target.minimumWorkerTechnique &&
          (!isSchoolType(target.type) ||
            worker.qualification >= (target.schoolMinimumTeacherQualification ?? 0)),
      )
      .map((worker) => ({
        ownerId: home.ownerId,
        ownerPatrimony: getPlayerTotalPatrimony(ownerPatrimonies, home.ownerId),
        cityId: home.cityId,
        type: home.type,
        x: home.x,
        y: home.y,
        id: `${home.id}:${worker.id}`,
        assignmentResidenceId: home.id,
        workerId: worker.id,
        occupants: 1,
        availableWorkers: 1,
        wellbeing: home.wellbeing,
        internalAppeal: home.wellbeing,
        technique: getWorkerTechnique(home.wellbeing),
        qualification: worker.qualification,
      })),
  );
  const selectedExtraordinaryCandidates = qualifiedExtraordinaryCandidates.slice(
    0,
    immediateHireLimit,
  );
  const selectedExtraordinaryByResidence = new Map<string, number>();
  for (const candidate of selectedExtraordinaryCandidates) {
    const residenceId = candidate.assignmentResidenceId ?? candidate.id;
    selectedExtraordinaryByResidence.set(
      residenceId,
      (selectedExtraordinaryByResidence.get(residenceId) ?? 0) + 1,
    );
  }
  let ordinaryCandidateLimit = immediateHireLimit - selectedExtraordinaryCandidates.length;
  const sortedCandidateHomes = [...candidateHomes].sort(
    (left, right) =>
      right.home.wellbeing - left.home.wellbeing ||
      left.home.id.localeCompare(right.home.id),
  );
  const availableHomes: EmploymentResidence[] = [];
  for (const { home, ordinaryWorkers } of sortedCandidateHomes) {
    if (
      getWorkerTechnique(home.wellbeing) < target.minimumWorkerTechnique ||
      (isSchoolType(target.type) &&
        (qualificationByResidence.get(home.id) ?? 0) <
          (target.schoolMinimumTeacherQualification ?? 0))
    ) continue;
    const selectedOrdinaryWorkers = Math.min(ordinaryWorkers, ordinaryCandidateLimit);
    ordinaryCandidateLimit -= selectedOrdinaryWorkers;
    const selectedExtraordinaryWorkers = selectedExtraordinaryByResidence.get(home.id) ?? 0;
    const availableWorkers = selectedOrdinaryWorkers + selectedExtraordinaryWorkers;
    if (availableWorkers === 0) continue;
    availableHomes.push({
      id: home.id,
      ownerId: home.ownerId,
      ownerPatrimony: getPlayerTotalPatrimony(ownerPatrimonies, home.ownerId),
      cityId: home.cityId,
      type: home.type,
      x: home.x,
      y: home.y,
      occupants: home.occupants,
      availableWorkers,
      wellbeing: home.wellbeing,
      internalAppeal: home.wellbeing,
      technique: getWorkerTechnique(home.wellbeing),
      qualification: qualificationByResidence.get(home.id) ?? 0,
    });
  }
  const workplace: EmploymentWorkplace = {
    id: target.id,
    ownerId: target.ownerId,
    cityId: target.cityId,
    type: target.type,
    x: target.x,
    y: target.y,
    wage: target.wage,
    workHoursPerDay: target.workHoursPerDay,
    desiredWorkers: immediateHireLimit,
    minimumWorkerTechnique: target.minimumWorkerTechnique,
    ...(isSchoolType(target.type)
      ? { minimumWorkerQualification: target.schoolMinimumTeacherQualification ?? 0 }
      : {}),
    status: target.status,
  };
  const temporaryCandidateCount = canHireTemporaryWorkers
    ? Math.min(temporaryPool.available, temporaryPoolSnapshot)
    : 0;
  const temporaryCandidates: EmploymentResidence[] = temporaryCandidateCount > 0
    ? [{
        id: `temporary:${target.cityId}`,
        cityId: target.cityId,
        temporaryCityId: target.cityId,
        temporaryEligiblePlayerIds: new Set([target.ownerId]),
        type: 'house_poor1',
        x: 0,
        y: 0,
        occupants: temporaryCandidateCount,
        availableWorkers: temporaryCandidateCount,
        wellbeing: 0,
        internalAppeal: 0,
        technique: temporaryPool.technique,
        qualification: temporaryPool.qualification,
      }]
    : [];
  const {
    individualAssignments,
    temporaryAssignments,
    aggregateAssignments,
  } = allocateWorkersWithTemporaryCandidates(
    availableHomes,
    [workplace],
    selectedExtraordinaryCandidates,
    temporaryCandidates,
  );
  const additionsByResidence = new Map<string, number>();
  const additionsByTemporaryCity = new Map<string, {
    count: number;
    technique: number;
    qualification: number;
  }>();
  for (const assignment of [
    ...individualAssignments,
    ...temporaryAssignments,
    ...aggregateAssignments,
  ]) {
    if (assignment.residenceId === null) {
      const current = additionsByTemporaryCity.get(assignment.temporaryCityId);
      const count = (current?.count ?? 0) + assignment.count;
      additionsByTemporaryCity.set(assignment.temporaryCityId, {
        count,
        technique:
          ((current?.technique ?? 0) * (current?.count ?? 0) +
            assignment.temporaryWorkerTechnique * assignment.count) /
          count,
        qualification:
          ((current?.qualification ?? 0) * (current?.count ?? 0) +
            assignment.temporaryWorkerQualification * assignment.count) /
          count,
      });
      continue;
    }
    additionsByResidence.set(
      assignment.residenceId,
      (additionsByResidence.get(assignment.residenceId) ?? 0) + assignment.count,
    );
  }
  const hiredWorkers = [...additionsByResidence.values()].reduce(
    (total, count) => total + count,
    0,
  ) + [...additionsByTemporaryCity.values()].reduce(
    (total, assignment) => total + assignment.count,
    0,
  );
  if (hiredWorkers === 0) return 0;

  if (additionsByResidence.size > 0) {
    await client.query(
      `INSERT INTO job_assignments (workplace_id, residence_id, count)
       SELECT $1, hires.residence_id, hires.count
       FROM UNNEST($2::uuid[], $3::integer[]) AS hires(residence_id, count)
       ON CONFLICT (workplace_id, residence_id) WHERE residence_id IS NOT NULL
       DO UPDATE SET count = job_assignments.count + EXCLUDED.count`,
      [buildingId, [...additionsByResidence.keys()], [...additionsByResidence.values()]],
    );
  }
  for (const [cityId, assignment] of additionsByTemporaryCity) {
    await client.query(
      `INSERT INTO job_assignments
         (workplace_id, residence_id, temporary_city_id, count,
          temporary_worker_technique, temporary_worker_qualification)
       VALUES ($1, NULL, $2, $3, $4, $5)
       ON CONFLICT (workplace_id, temporary_city_id)
         WHERE temporary_city_id IS NOT NULL
       DO UPDATE SET
         temporary_worker_technique =
           (job_assignments.count * job_assignments.temporary_worker_technique
             + EXCLUDED.count * EXCLUDED.temporary_worker_technique)
           / (job_assignments.count + EXCLUDED.count),
         temporary_worker_qualification =
           (job_assignments.count * job_assignments.temporary_worker_qualification
             + EXCLUDED.count * EXCLUDED.temporary_worker_qualification)
           / (job_assignments.count + EXCLUDED.count),
         count = job_assignments.count + EXCLUDED.count`,
      [
        buildingId,
        cityId,
        assignment.count,
        assignment.technique,
        assignment.qualification,
      ],
    );
  }
  const individualWorkerIds = individualAssignments.flatMap((assignment) =>
    'workerId' in assignment && assignment.workerId ? [assignment.workerId] : [],
  );
  if (individualWorkerIds.length > 0) {
    const { rowCount } = await client.query(
      `UPDATE extraordinary_residents
       SET workplace_id = $1
       WHERE id = ANY($2::uuid[]) AND workplace_id IS NULL`,
      [buildingId, individualWorkerIds],
    );
    if (rowCount !== individualWorkerIds.length) {
      throw new Error(`A contratação individual da obra ${buildingId} mudou durante a alocação.`);
    }
  }
  await client.query(
    `UPDATE all_buildings
     SET intermittent_hires_today = $2,
         intermittent_hiring_day = $3::date
     WHERE id = $1`,
    [buildingId, currentHires + hiredWorkers, targetRow.day],
  );
  return hiredWorkers;
}

let constructionWorkRetryAfter = 0;

async function runConstructionWorkPeriod(): Promise<boolean> {
  if (Date.now() < constructionWorkRetryAfter) return false;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
    const { rows: stateRows } = await client.query<{
      world_time: Date;
      last_construction_work_period: Date | null;
    }>(
      `SELECT world_time, last_construction_work_period
       FROM world_state WHERE id = 1 FOR UPDATE`,
    );
    const state = stateRows[0];
    if (!state) throw new Error('O relógio do mundo não está disponível para o progresso das obras.');

    const periodMilliseconds = CONSTRUCTION_WORK_PERIOD_HOURS * 60 * 60 * 1000;
    const latestPeriod =
      Math.floor(state.world_time.getTime() / periodMilliseconds) * periodMilliseconds;
    const lastPeriod = state.last_construction_work_period?.getTime() ?? null;
    const firstDuePeriod = lastPeriod === null ? latestPeriod : lastPeriod + periodMilliseconds;
    if (firstDuePeriod > latestPeriod) {
      await client.query('COMMIT');
      constructionWorkRetryAfter = 0;
      return false;
    }

    await client.query(
      `UPDATE all_buildings
       SET construction_started_world_time = $1::timestamptz
       WHERE status = 'under_construction'
         AND construction_started_world_time IS NULL`,
      [new Date(firstDuePeriod)],
    );
    const { rows: constructionRows } = await client.query<
      ResidentialBuildingRow & { created_by: string }
    >(
      `SELECT ${ALL_BUILDING_COLUMNS}, created_by
       FROM all_buildings
       WHERE active = TRUE AND status = 'under_construction'
       ORDER BY started_at, id`,
    );
    const { rows: workerRows } = constructionRows.length > 0
      ? await client.query<{ workplace_id: string; workers: number }>(
          `SELECT workplace_id, SUM(count)::int AS workers
           FROM job_assignments
           WHERE workplace_id = ANY($1::uuid[])
           GROUP BY workplace_id`,
          [constructionRows.map((building) => building.id)],
        )
      : { rows: [] };
    const workersByWorkplace = new Map(
      workerRows.map((row) => [row.workplace_id, row.workers]),
    );
    const constructionCityIds = [...new Set(
      constructionRows
        .filter((building) => (workersByWorkplace.get(building.id) ?? 0) > 0)
        .map((building) => building.city_id),
    )];
    const { rows: constructionPolicyRows } = constructionCityIds.length > 0
      ? await client.query<{
          city_id: string;
          municipal_laws: unknown;
          account_id: string | null;
        }>(
          `SELECT city.id AS city_id, city.municipal_laws, account.account_id
           FROM city_assemblies city
           LEFT JOIN municipality_accounts account ON account.city_id = city.id
           WHERE city.id = ANY($1::uuid[])`,
          [constructionCityIds],
        )
      : { rows: [] };
    const constructionLawsByCityId = new Map<string, MunicipalLaws>();
    const constructionAccountByCityId = new Map<string, string>();
    for (const row of constructionPolicyRows) {
      const laws = parseMunicipalLaws(row.municipal_laws, demandBasicByProduct);
      if (!laws || !row.account_id) {
        throw new Error(`As leis ou a conta municipal de ${row.city_id} são inválidas.`);
      }
      constructionLawsByCityId.set(row.city_id, laws);
      constructionAccountByCityId.set(row.city_id, row.account_id);
    }
    const updates = new Map<string, {
      id: string;
      done: number;
      completed: boolean;
      maximumWorkers: number;
      building: ResidentialBuildingRow & { created_by: string };
    }>();
    let payrollSettled = false;
    for (let period = firstDuePeriod; period <= latestPeriod; period += periodMilliseconds) {
      const periodDate = new Date(period);
      const installmentIndex = Math.floor(
        periodDate.getUTCHours() / CONSTRUCTION_WORK_PERIOD_HOURS,
      );
      if (
        periodDate.getUTCMinutes() !== 0 ||
        periodDate.getUTCSeconds() !== 0 ||
        periodDate.getUTCMilliseconds() !== 0 ||
        periodDate.getUTCHours() % CONSTRUCTION_WORK_PERIOD_HOURS !== 0
      ) {
        throw new Error('O checkpoint da folha de construção não está alinhado ao relógio.');
      }
      const wageExpenseByOwner = new Map<string, number>();
      const grossSalaryByCity = new Map<string, number>();
      const incentiveSalaryByCityAndOwner = new Map<string, Map<string, number>>();
      for (const site of constructionRows) {
        const constructionStartedAt =
          site.construction_started_world_time?.getTime() ?? firstDuePeriod;
        const current = updates.get(site.id);
        if (constructionStartedAt > period || current?.completed) continue;
        const assignedWorkers = workersByWorkplace.get(site.id) ?? 0;
        if (assignedWorkers > 0) {
          const dailyWage = roundCurrency(assignedWorkers * site.wage);
          const installment = getConstructionPayrollInstallment(
            dailyWage,
            installmentIndex,
          );
          if (installment > 0) {
            wageExpenseByOwner.set(
              site.created_by,
              roundCurrency((wageExpenseByOwner.get(site.created_by) ?? 0) + installment),
            );
          }
          if (dailyWage > 0) {
            const laws = constructionLawsByCityId.get(site.city_id);
            const kind = RESIDENCES[site.building_type].kind;
            if (laws && isMunicipalSalaryTaxEnabled(laws, kind)) {
              grossSalaryByCity.set(
                site.city_id,
                (grossSalaryByCity.get(site.city_id) ?? 0) + assignedWorkers * site.wage,
              );
            }
            if (laws && isMunicipalIncentiveEnabled(laws, kind)) {
              const salariesByOwner =
                incentiveSalaryByCityAndOwner.get(site.city_id) ?? new Map<string, number>();
              salariesByOwner.set(
                site.created_by,
                (salariesByOwner.get(site.created_by) ?? 0) + assignedWorkers * site.wage,
              );
              incentiveSalaryByCityAndOwner.set(site.city_id, salariesByOwner);
            }
          }
        }
        const workers = getWorkPointWorkerCount(
          site.status,
          assignedWorkers,
          RESIDENCES[site.building_type].fixedResidentWorkers === true,
          site.occupants,
        );
        if (workers === 0) continue;
        const done = current?.done ?? site.work_points_done;
        const needed = getRequiredConstructionWorkPoints(
          site.building_type,
          site.building_number,
        );
        const progress = advanceConstructionPeriod(
          done,
          needed,
          workers,
          site.work_hours_per_day,
          RESIDENCE_STATS.health,
          site.average_worker_technique ?? 10,
        );
        updates.set(site.id, {
          id: site.id,
          done: progress.done,
          completed: progress.completed,
          maximumWorkers: RESIDENCES[site.building_type].maxWorkers,
          building: site,
        });
      }
      const salaryTaxByMunicipalAccount = new Map<string, number>();
      const salaryTaxIncomeByCity = new Map<string, number>();
      for (const [cityId, grossSalary] of grossSalaryByCity) {
        const accountId = constructionAccountByCityId.get(cityId);
        if (!accountId) {
          throw new Error(`A conta municipal da cidade ${cityId} não foi encontrada.`);
        }
        const dailyTax = roundCurrency(grossSalary * MUNICIPAL_SALARY_TAX_RATE);
        const installment = getConstructionPayrollInstallment(dailyTax, installmentIndex);
        if (installment > 0) {
          salaryTaxByMunicipalAccount.set(
            accountId,
            roundCurrency((salaryTaxByMunicipalAccount.get(accountId) ?? 0) + installment),
          );
          salaryTaxIncomeByCity.set(cityId, installment);
        }
      }
      const incentiveDebitByMunicipalAccount = new Map<string, number>();
      const productionIncentiveExpenseByCity = new Map<string, number>();
      const incentiveCreditByOwner = new Map<string, number>();
      for (const [cityId, salariesByOwner] of incentiveSalaryByCityAndOwner) {
        const accountId = constructionAccountByCityId.get(cityId);
        if (!accountId) {
          throw new Error(`A conta municipal da cidade ${cityId} não foi encontrada.`);
        }
        let cityIncentives = 0;
        for (const [ownerId, grossSalary] of salariesByOwner) {
          const dailyIncentive = roundCurrency(
            grossSalary * MUNICIPAL_BUSINESS_INCENTIVE_RATE,
          );
          const installment = getConstructionPayrollInstallment(
            dailyIncentive,
            installmentIndex,
          );
          if (installment <= 0) continue;
          cityIncentives = roundCurrency(cityIncentives + installment);
          incentiveCreditByOwner.set(
            ownerId,
            roundCurrency((incentiveCreditByOwner.get(ownerId) ?? 0) + installment),
          );
        }
        if (cityIncentives > 0) {
          incentiveDebitByMunicipalAccount.set(accountId, cityIncentives);
          productionIncentiveExpenseByCity.set(cityId, cityIncentives);
        }
      }
      await applyWalletBatch(client, wageExpenseByOwner, 'debit');
      await applyWalletBatch(client, salaryTaxByMunicipalAccount, 'credit');
      await applyWalletBatch(client, incentiveDebitByMunicipalAccount, 'debit');
      await applyWalletBatch(client, incentiveCreditByOwner, 'credit');
      const financeCityIds = [...new Set([
        ...salaryTaxIncomeByCity.keys(),
        ...productionIncentiveExpenseByCity.keys(),
      ])];
      if (financeCityIds.length > 0) {
        await client.query(
          `INSERT INTO municipal_law_finance_history
             (city_id, day, salary_tax_income, production_incentive_expense)
           SELECT changes.city_id, $4::date, changes.salary_tax_income,
                  changes.production_incentive_expense
           FROM UNNEST($1::uuid[], $2::numeric[], $3::numeric[])
             AS changes(city_id, salary_tax_income, production_incentive_expense)
           ON CONFLICT (city_id, day) DO UPDATE
           SET salary_tax_income =
                 municipal_law_finance_history.salary_tax_income + EXCLUDED.salary_tax_income,
               production_incentive_expense =
                 municipal_law_finance_history.production_incentive_expense
                   + EXCLUDED.production_incentive_expense`,
          [
            financeCityIds,
            financeCityIds.map((cityId) => salaryTaxIncomeByCity.get(cityId) ?? 0),
            financeCityIds.map(
              (cityId) => productionIncentiveExpenseByCity.get(cityId) ?? 0,
            ),
            periodDate.toISOString().slice(0, 10),
          ],
        );
      }
      payrollSettled =
        payrollSettled ||
        wageExpenseByOwner.size > 0 ||
        salaryTaxByMunicipalAccount.size > 0 ||
        incentiveCreditByOwner.size > 0;
    }

    const completedSites = [...updates.values()].filter((update) => update.completed);
    const shopCompletionDefaults: Array<{
      id: string;
      desiredWorkers: number;
      wage: number;
      price: number;
    }> = [];
    for (const update of completedSites) {
      const site = update.building;
      if (RESIDENCES[site.building_type].kind !== 'shop') continue;
      const defaults = await getShopCompletionDefaults(client, {
        id: site.id,
        type: site.building_type,
        cityId: site.city_id,
        tileX: site.tile_x,
        tileY: site.tile_y,
        selectedStockProductId: site.selected_stock_product_id,
      });
      shopCompletionDefaults.push({ id: site.id, ...defaults });
    }
    if (updates.size > 0) {
      const constructionUpdates = [...updates.values()];
      await client.query(
        `UPDATE all_buildings building
         SET work_points_done = progress.work_points_done,
             status = CASE WHEN progress.completed THEN 'completed' ELSE building.status END,
             completed_at = CASE
               WHEN progress.completed THEN clock_timestamp()
               ELSE building.completed_at
             END,
             desired_workers = CASE
               WHEN progress.completed THEN COALESCE(
                 shop_defaults.desired_workers,
                 LEAST(building.desired_workers, progress.maximum_workers)
               )
               ELSE building.desired_workers
             END,
             fixed_desired_workers = CASE
               WHEN progress.completed THEN COALESCE(
                 shop_defaults.desired_workers,
                 LEAST(building.fixed_desired_workers, progress.maximum_workers)
               )
               ELSE building.fixed_desired_workers
             END,
             wage = CASE
               WHEN progress.completed THEN COALESCE(shop_defaults.wage, building.wage)
               ELSE building.wage
             END,
             price = CASE
               WHEN progress.completed THEN COALESCE(shop_defaults.price, building.price)
               ELSE building.price
             END
         FROM UNNEST(
           $1::uuid[], $2::double precision[], $3::boolean[], $4::integer[]
         ) AS progress(id, work_points_done, completed, maximum_workers)
         LEFT JOIN LATERAL (
           SELECT defaults.desired_workers, defaults.wage, defaults.price
           FROM UNNEST(
             $5::uuid[], $6::integer[], $7::float8[], $8::float8[]
           ) AS defaults(id, desired_workers, wage, price)
           WHERE defaults.id = progress.id
         ) AS shop_defaults ON TRUE
         WHERE building.id = progress.id`,
        [
          constructionUpdates.map((update) => update.id),
          constructionUpdates.map((update) => update.done),
          constructionUpdates.map((update) => update.completed),
          constructionUpdates.map((update) => update.maximumWorkers),
          shopCompletionDefaults.map((defaults) => defaults.id),
          shopCompletionDefaults.map((defaults) => defaults.desiredWorkers),
          shopCompletionDefaults.map((defaults) => defaults.wage),
          shopCompletionDefaults.map((defaults) => defaults.price),
        ],
      );
      for (const update of completedSites) {
        await limitJobAssignments(client, update.id, update.maximumWorkers);
      }
    }

    await client.query(
      `UPDATE world_state
       SET last_construction_work_period = $1::timestamptz
       WHERE id = 1`,
      [new Date(latestPeriod)],
    );
    await client.query('COMMIT');
    constructionWorkRetryAfter = 0;
    return updates.size > 0 || payrollSettled;
  } catch (error: unknown) {
    await client.query('ROLLBACK').catch((rollbackError: unknown) => {
      console.error('Não foi possível reverter o progresso do período de construção:', rollbackError);
    });
    constructionWorkRetryAfter = Date.now() + 60_000;
    console.error('Não foi possível avançar o progresso das construções:', error);
    return false;
  } finally {
    client.release();
  }
}

interface ProductionHistoryEntry {
  buildingId: string;
  productId?: string;
  workPoints?: number;
  produced?: number;
  transported?: number;
  efficiency?: number;
  workPointsPerUnit?: number;
}

async function applyWalletBatch(
  client: PoolClient,
  amountsByUser: Map<string, number>,
  operation: 'credit' | 'debit',
): Promise<void> {
  if (amountsByUser.size === 0) return;
  const userIds = [...amountsByUser.keys()];
  const amounts = userIds.map((userId) => amountsByUser.get(userId) ?? 0);
  const balanceChange = operation === 'credit' ? '+' : '-';
  const conflictAmount = operation === 'credit'
    ? 'EXCLUDED.balance - $3::numeric'
    : '$3::numeric - EXCLUDED.balance';
  await client.query(
    `INSERT INTO player_wallets (user_id, balance)
     SELECT changes.user_id, $3::numeric ${balanceChange} changes.amount
     FROM UNNEST($1::text[], $2::numeric[]) AS changes(user_id, amount)
     WHERE TRUE
     ON CONFLICT (user_id) DO UPDATE
     SET balance = player_wallets.balance ${balanceChange} (${conflictAmount})`,
    [userIds, amounts, STARTING_BALANCE],
  );
}

async function removeCrossCityJobAssignments(
  client: PoolClient,
  buildingId: string | null = null,
): Promise<void> {
  await client.query(
    `DELETE FROM job_assignments assignment
     USING all_buildings workplace, all_buildings residence
     WHERE assignment.workplace_id = workplace.id
       AND assignment.residence_id = residence.id
       AND workplace.city_id <> residence.city_id
       AND ($1::uuid IS NULL OR workplace.id = $1 OR residence.id = $1)`,
    [buildingId],
  );
  await client.query(
    `DELETE FROM job_assignments assignment
       USING all_buildings workplace
       WHERE assignment.workplace_id = workplace.id
         AND assignment.residence_id IS NULL
         AND assignment.temporary_city_id IS NOT NULL
         AND workplace.city_id <> assignment.temporary_city_id
         AND ($1::uuid IS NULL OR workplace.id = $1
           OR assignment.temporary_city_id = $1)`,
    [buildingId],
  );
}

async function logProductionBatch(
  client: { query: (text: string, values: unknown[]) => Promise<unknown> },
  day: string,
  entries: ProductionHistoryEntry[],
) {
  if (entries.length === 0) return;
  await client.query('SAVEPOINT production_log', []);
  try {
    await client.query(
      `WITH batch AS MATERIALIZED (
         SELECT *
         FROM UNNEST(
           $2::uuid[], $3::double precision[], $4::double precision[],
           $5::double precision[], $6::double precision[], $7::double precision[],
           $8::text[]
         ) AS input_rows(
           building_id, work_points, produced, transported, efficiency, work_points_per_unit,
           product_id
         )
       ), updated AS (
         UPDATE production_history history
         SET product_id = COALESCE(batch.product_id, history.product_id),
             work_points = COALESCE(batch.work_points, history.work_points),
             produced = COALESCE(batch.produced, history.produced),
             produced_total = history.produced_total + COALESCE(batch.produced, 0),
             transported = history.transported + COALESCE(batch.transported, 0),
             efficiency = COALESCE(batch.efficiency, history.efficiency),
             work_points_per_unit = COALESCE(
               batch.work_points_per_unit, history.work_points_per_unit
             )
         FROM batch
         WHERE history.building_id = batch.building_id AND history.day = $1::date
         RETURNING history.building_id
       )
       INSERT INTO production_history
         (
           building_id, day, product_id, work_points, produced, produced_total, transported,
           efficiency, work_points_per_unit
         )
       SELECT batch.building_id, $1::date, batch.product_id,
              COALESCE(batch.work_points, 0), COALESCE(batch.produced, 0),
              COALESCE(batch.produced, 0), COALESCE(batch.transported, 0),
              COALESCE(batch.efficiency, 100),
              batch.work_points_per_unit
       FROM batch
       LEFT JOIN updated USING (building_id)
       WHERE updated.building_id IS NULL`,
      [
        day,
        entries.map((entry) => entry.buildingId),
        entries.map((entry) => entry.workPoints ?? null),
        entries.map((entry) => entry.produced ?? null),
        entries.map((entry) => entry.transported ?? null),
        entries.map((entry) => entry.efficiency ?? null),
        entries.map((entry) => entry.workPointsPerUnit ?? null),
        entries.map((entry) => entry.productId ?? null),
      ],
    );
    await client.query('RELEASE SAVEPOINT production_log', []);
  } catch (error) {
    await client.query('ROLLBACK TO SAVEPOINT production_log', []);
    await client.query('RELEASE SAVEPOINT production_log', []);
    console.error('Não foi possível gravar o histórico de produção:', error);
  }
}

function getProductionWorkPointsPerProductUnit(
  definition: (typeof RESIDENCES)[ResidenceType],
  observedFarmWorkPointsPerUnit: number | null = null,
): number | null {
  if (definition.cropRule) {
    if (
      observedFarmWorkPointsPerUnit !== null &&
      Number.isFinite(observedFarmWorkPointsPerUnit) &&
      observedFarmWorkPointsPerUnit >= 0
    ) {
      return observedFarmWorkPointsPerUnit;
    }
    const rule = definition.cropRule;
    let total = 0;
    for (let month = 1; month <= 12; month += 1) {
      const plantedDay = `2024-${String(month).padStart(2, '0')}-15`;
      const growthDays =
        (Date.parse(`${getHarvestDay(plantedDay, rule.growthMonths)}T00:00:00.000Z`) -
          Date.parse(`${plantedDay}T00:00:00.000Z`)) /
        86_400_000;
      const plantingFactor = rule.plantingEfficiencyByQuarter[Math.floor((month - 1) / 3)];
      const expectedYield = rule.baseYield * plantingFactor;
      if (expectedYield <= 0) continue;
      total +=
        (rule.dailyWorkPoints * growthDays) / expectedYield +
        rule.harvestWorkPointsPerUnit;
    }
    return total / 12;
  }
  const rule = definition.production;
  return rule ? rule.workPointsPerUnit / (rule.batchSize ?? 1) : null;
}

function getConfiguredProductionInputsPerUnit(
  definition: (typeof RESIDENCES)[ResidenceType],
): { productId: string; quantity: number }[] {
  const rule = definition.production;
  if (!rule) return [];
  const batchSize = rule.batchSize ?? 1;
  const quantities = new Map<string, number>();
  const addInput = (productId: string | undefined, batchQuantity: number | undefined) => {
    if (productId && batchQuantity && batchQuantity > 0) {
      quantities.set(productId, (quantities.get(productId) ?? 0) + batchQuantity / batchSize);
    }
  };
  addInput('wood', rule.batchWood);
  addInput('iron', rule.batchIron);
  addInput('charcoal', rule.batchCharcoal);
  addInput('tools', rule.batchTools);
  addInput(rule.batchStockProductId, rule.batchStockAmount);
  for (const [productId, quantity] of Object.entries(rule.batchInputs ?? {})) {
    addInput(productId, quantity);
  }
  for (const [productId, quantity] of Object.entries(rule.batchInputRates ?? {})) {
    addInput(productId, quantity);
  }
  return [...quantities].map(([productId, quantity]) => ({ productId, quantity }));
}

function getProductionUnitCostCalculation(
  definition: (typeof RESIDENCES)[ResidenceType],
  produced: number,
  workPoints: number,
  employeeExpense: number,
  recordedInputs: readonly { productId: string; quantity: number }[] | undefined,
  previousCost: number | null,
  getPreviousInputCost: (productId: string) => number | null,
  observedFarmWorkPointsPerUnit: number | null = null,
): { unitCost: number | null; breakdown: ProductionUnitCostBreakdown | null } {
  const costPerWorkPoint = workPoints > 0 ? employeeExpense / workPoints : null;
  const workPointsPerUnit = getProductionWorkPointsPerProductUnit(
    definition,
    observedFarmWorkPointsPerUnit,
  );
  if (costPerWorkPoint === null || workPointsPerUnit === null) {
    return { unitCost: previousCost, breakdown: null };
  }
  const inputsPerUnit = recordedInputs?.length
    ? recordedInputs.map((input) => ({
        productId: input.productId,
        quantity: getConsumedInputQuantityPerProducedUnit(input.quantity, produced),
        unitCost: getPreviousInputCost(input.productId),
      }))
    : getConfiguredProductionInputsPerUnit(definition).map((input) => ({
        productId: input.productId,
        quantity: input.quantity,
        unitCost: getPreviousInputCost(input.productId),
      }));
  const breakdown = estimateProductionUnitCostBreakdown(
    workPointsPerUnit,
    costPerWorkPoint,
    inputsPerUnit,
  );
  return { unitCost: breakdown.unitCost, breakdown };
}

async function loadOpeningProductStocks(client: PoolClient): Promise<Map<string, number>> {
  const stockBuildings = Object.entries(RESIDENCES).flatMap(
    ([buildingType, definition]) =>
      definition.stockProductId ? [[buildingType, definition.stockProductId] as const] : [],
  );
  const { rows } = await client.query<{
    user_id: string;
    product_id: string;
    quantity: number;
  }>(
    `WITH inventories AS (
       SELECT building.created_by AS user_id, stock.product_id,
              SUM(stock.quantity)::float8 AS quantity
       FROM warehouse_stock stock
       JOIN all_buildings building ON building.id = stock.building_id
       GROUP BY building.created_by, stock.product_id
       UNION ALL
       SELECT building.created_by AS user_id, stock.product_id,
              SUM(stock.quantity)::float8 AS quantity
       FROM building_input_stock stock
       JOIN all_buildings building ON building.id = stock.building_id
       GROUP BY building.created_by, stock.product_id
       UNION ALL
       SELECT building.created_by AS user_id,
              COALESCE(building.selected_stock_product_id, products.product_id) AS product_id,
              SUM(building.stock)::float8 AS quantity
       FROM all_buildings building
       JOIN UNNEST($1::text[], $2::text[]) AS products(building_type, product_id)
         ON products.building_type = building.building_type
       WHERE building.stock > 0
       GROUP BY building.created_by,
                COALESCE(building.selected_stock_product_id, products.product_id)
       UNION ALL
       SELECT building.created_by AS user_id, stock.product_id,
              SUM(stock.quantity)::float8 AS quantity
       FROM all_buildings building
       CROSS JOIN LATERAL (
         VALUES
           ('tools'::text, building.tool_stock::double precision),
           ('wood'::text, building.wood_stock::double precision),
           ('iron'::text, building.iron_stock::double precision),
           ('charcoal'::text, building.charcoal_stock::double precision),
           ('sugarcane'::text, building.sugarcane_stock::double precision)
       ) AS stock(product_id, quantity)
       WHERE stock.quantity > 0
       GROUP BY building.created_by, stock.product_id
     )
     SELECT user_id, product_id, SUM(quantity)::float8 AS quantity
     FROM inventories
     GROUP BY user_id, product_id`,
    [
      stockBuildings.map(([buildingType]) => buildingType),
      stockBuildings.map(([, productId]) => productId),
    ],
  );
  return new Map(
    rows.map((row) => [`${row.user_id}\u0000${row.product_id}`, row.quantity]),
  );
}

async function recordProductCostEstimates(
  client: PoolClient,
  day: string,
  openingStocks: ReadonlyMap<string, number>,
): Promise<void> {
  const [
    previousCostResult,
    sameDayCostResult,
    producerHistoryResult,
    productionInputResult,
    importResult,
    ownerResult,
  ] = await Promise.all([
    client.query<{ user_id: string; product_id: string; unit_cost: string }>(
      `SELECT DISTINCT ON (user_id, product_id) user_id, product_id, unit_cost::text
       FROM product_cost_history
       WHERE day < $1::date
       ORDER BY user_id, product_id, day DESC`,
      [day],
    ),
    client.query<{
      user_id: string;
      product_id: string;
      opening_stock_quantity: number | null;
    }>(
      `SELECT user_id, product_id, opening_stock_quantity
       FROM product_cost_history
       WHERE day = $1::date`,
      [day],
    ),
    client.query<{
      id: string;
      user_id: string;
      building_type: ResidenceType;
      selected_stock_product_id: string | null;
      product_id: string | null;
      produced: number;
      work_points: number;
      work_points_per_unit: number | null;
      employee_expense: number;
    }>(
      `SELECT building.id, building.created_by AS user_id, building.building_type,
              building.selected_stock_product_id, history.product_id,
              history.produced_total AS produced, history.work_points,
              history.work_points_per_unit,
              COALESCE(payroll.employee_expense, 0)::float8 AS employee_expense
       FROM production_history history
       JOIN all_buildings building ON building.id = history.building_id
       LEFT JOIN building_payroll_history payroll
         ON payroll.building_id = building.id AND payroll.day = history.day
       WHERE history.day = $1::date
         AND building.building_type = ANY($2::text[])
         AND building.status = 'completed'`,
      [day, PRODUCT_PRODUCER_TYPES],
    ),
    client.query<{ building_id: string; product_id: string; quantity: number }>(
      `SELECT history.building_id, history.product_id, history.quantity
       FROM production_input_history history
       JOIN all_buildings building ON building.id = history.building_id
       WHERE history.day = $1::date
         AND building.building_type = ANY($2::text[])`,
      [day, PRODUCT_PRODUCER_TYPES],
    ),
    client.query<{
      user_id: string;
      product_id: string;
      quantity: string;
      expense: string;
    }>(
      `SELECT buyer.created_by AS user_id, history.product_id,
              SUM(history.quantity)::text AS quantity,
              SUM(history.quantity::numeric * history.unit_price)::text AS expense
       FROM warehouse_trade_history history
       JOIN all_buildings buyer ON buyer.id = history.buyer_id
       JOIN all_buildings seller ON seller.id = history.seller_id
       WHERE history.day = $1::date
         AND buyer.created_by <> seller.created_by
       GROUP BY buyer.created_by, history.product_id`,
      [day],
    ),
    client.query<{ user_id: string }>(
      'SELECT DISTINCT created_by AS user_id FROM all_buildings',
    ),
  ]);
  const previousCosts = new Map<string, number>(
    previousCostResult.rows.map((row) => [
      `${row.user_id}\u0000${row.product_id}`,
      Number(row.unit_cost),
    ]),
  );
  const sameDayOpeningStocks = new Map<string, number | null>();
  for (const row of sameDayCostResult.rows) {
    sameDayOpeningStocks.set(
      `${row.user_id}\u0000${row.product_id}`,
      row.opening_stock_quantity,
    );
  }
  const inputsByBuilding = new Map<string, { productId: string; quantity: number }[]>();
  for (const row of productionInputResult.rows) {
    const inputs = inputsByBuilding.get(row.building_id) ?? [];
    inputs.push({ productId: row.product_id, quantity: row.quantity });
    inputsByBuilding.set(row.building_id, inputs);
  }
  const productionByProduct = new Map<
    string,
    { quantity: number; totalCost: number }
  >();
  for (const row of producerHistoryResult.rows) {
    const definition = RESIDENCES[row.building_type];
    const productId = row.product_id ?? getSelectedOutputProductId(
      row.building_type,
      row.selected_stock_product_id,
    );
    if (!productId || row.produced <= 0) continue;
    const key = `${row.user_id}\u0000${productId}`;
    const productionRule = getProductionRuleForBuilding(row.building_type, productId);
    const productionDefinition = productionRule
      ? { ...definition, production: productionRule }
      : definition;
    const calculation = getProductionUnitCostCalculation(
      productionDefinition,
      row.produced,
      row.work_points,
      row.employee_expense,
      inputsByBuilding.get(row.id),
      previousCosts.get(key) ?? null,
      (inputProductId) =>
        previousCosts.get(`${row.user_id}\u0000${inputProductId}`) ?? null,
      row.work_points_per_unit,
    );
    const productionUnitCost = calculation.unitCost;
    if (productionUnitCost === null) continue;
    const production = productionByProduct.get(key) ?? { quantity: 0, totalCost: 0 };
    production.quantity += row.produced;
    production.totalCost += row.produced * productionUnitCost;
    productionByProduct.set(key, production);
  }
  const importsByProduct = new Map<
    string,
    { quantity: number; expense: number }
  >();
  for (const row of importResult.rows) {
    importsByProduct.set(`${row.user_id}\u0000${row.product_id}`, {
      quantity: Number(row.quantity),
      expense: Number(row.expense),
    });
  }
  const owners = new Set(ownerResult.rows.map((row) => row.user_id));
  for (const row of importResult.rows) owners.add(row.user_id);
  const entries: {
    userId: string;
    productId: string;
    unitCost: number;
    sourceQuantity: number;
    openingStockQuantity: number | null;
  }[] = [];
  for (const userId of owners) {
    for (const product of PRODUCTS) {
      const key = `${userId}\u0000${product.id}`;
      const previousUnitCost = previousCosts.get(key) ?? null;
      const openingStockQuantity = sameDayOpeningStocks.has(key)
        ? sameDayOpeningStocks.get(key) ?? null
        : openingStocks.get(key) ?? 0;
      const production = productionByProduct.get(key) ?? { quantity: 0, totalCost: 0 };
      const imported = importsByProduct.get(key) ?? { quantity: 0, expense: 0 };
      const estimate = estimateBlendedUnitCost({
        openingStockQuantity: openingStockQuantity ?? 0,
        producedQuantity: production.quantity,
        productionUnitCost:
          production.quantity > 0 ? production.totalCost / production.quantity : null,
        importedQuantity: imported.quantity,
        importExpense: imported.expense,
        previousUnitCost,
      });
      if (estimate.unitCost === null) continue;
      entries.push({
        userId,
        productId: product.id,
        unitCost: estimate.unitCost,
        sourceQuantity: estimate.sourceQuantity,
        openingStockQuantity,
      });
    }
  }
  if (entries.length === 0) return;
  await client.query(
    `INSERT INTO product_cost_history
       (user_id, product_id, day, unit_cost, source_quantity, opening_stock_quantity)
     SELECT batch.user_id, batch.product_id, $1::date, batch.unit_cost,
            batch.source_quantity, batch.opening_stock_quantity
     FROM UNNEST(
       $2::text[], $3::text[], $4::numeric[], $5::double precision[], $6::double precision[]
     ) AS batch(user_id, product_id, unit_cost, source_quantity, opening_stock_quantity)
     ON CONFLICT (user_id, product_id, day) DO UPDATE
     SET unit_cost = EXCLUDED.unit_cost,
         source_quantity = EXCLUDED.source_quantity,
         opening_stock_quantity = EXCLUDED.opening_stock_quantity`,
    [
      day,
      entries.map((entry) => entry.userId),
      entries.map((entry) => entry.productId),
      entries.map((entry) => entry.unitCost),
      entries.map((entry) => entry.sourceQuantity),
      entries.map((entry) => entry.openingStockQuantity),
    ],
  );
  await client.query(
    `INSERT INTO player_product_costs (user_id, product_id, unit_cost, updated_day)
     SELECT batch.user_id, batch.product_id, batch.unit_cost, $4::date
     FROM UNNEST($1::text[], $2::text[], $3::numeric[])
       AS batch(user_id, product_id, unit_cost)
     ON CONFLICT (user_id, product_id) DO UPDATE
     SET unit_cost = EXCLUDED.unit_cost,
         updated_day = EXCLUDED.updated_day`,
    [
      entries.map((entry) => entry.userId),
      entries.map((entry) => entry.productId),
      entries.map((entry) => entry.unitCost),
      day,
    ],
  );
}

async function getAccountingProductCostBreakdowns(
  userId: string,
  costRows: readonly {
    productId: string;
    updatedDay: string;
    openingStockQuantity: number | null;
  }[],
): Promise<Map<string, AccountingProductUnitCostBreakdown>> {
  const rowsByDay = new Map<string, Map<string, number | null>>();
  for (const row of costRows) {
    const products = rowsByDay.get(row.updatedDay) ?? new Map<string, number | null>();
    products.set(row.productId, row.openingStockQuantity);
    rowsByDay.set(row.updatedDay, products);
  }
  const breakdowns = new Map<string, AccountingProductUnitCostBreakdown>();
  for (const [day] of rowsByDay) {
    const [previousCostResult, productionResult, productionInputResult, importResult] =
      await Promise.all([
        pool.query<{ product_id: string; unit_cost: string }>(
          `SELECT DISTINCT ON (product_id) product_id, unit_cost::text
           FROM product_cost_history
           WHERE user_id = $1 AND day < $2::date
           ORDER BY product_id, day DESC`,
          [userId, day],
        ),
        pool.query<{
          id: string;
          building_type: ResidenceType;
          selected_stock_product_id: string | null;
          product_id: string | null;
          produced: number;
          work_points: number;
          work_points_per_unit: number | null;
          employee_expense: number;
        }>(
          `SELECT building.id, building.building_type,
                  building.selected_stock_product_id, history.product_id,
                  history.produced_total AS produced, history.work_points,
                  history.work_points_per_unit,
                  COALESCE(payroll.employee_expense, 0)::float8 AS employee_expense
           FROM production_history history
           JOIN all_buildings building ON building.id = history.building_id
           LEFT JOIN building_payroll_history payroll
             ON payroll.building_id = building.id AND payroll.day = history.day
           WHERE history.day = $2::date AND building.created_by = $1
             AND building.building_type = ANY($3::text[])
             AND building.status = 'completed'`,
          [userId, day, PRODUCT_PRODUCER_TYPES],
        ),
        pool.query<{ building_id: string; product_id: string; quantity: number }>(
          `SELECT history.building_id, history.product_id, history.quantity
           FROM production_input_history history
           JOIN all_buildings building ON building.id = history.building_id
           WHERE history.day = $2::date AND building.created_by = $1
             AND building.building_type = ANY($3::text[])`,
          [userId, day, PRODUCT_PRODUCER_TYPES],
        ),
        pool.query<{
          product_id: string;
          quantity: number;
          expense: number;
        }>(
          `SELECT history.product_id, SUM(history.quantity)::float8 AS quantity,
                  SUM(history.quantity::numeric * history.unit_price)::float8 AS expense
           FROM warehouse_trade_history history
           JOIN all_buildings buyer ON buyer.id = history.buyer_id
           JOIN all_buildings seller ON seller.id = history.seller_id
           WHERE history.day = $2::date AND buyer.created_by = $1
             AND buyer.created_by <> seller.created_by
           GROUP BY history.product_id`,
          [userId, day],
        ),
      ]);
    const previousCosts = new Map(
      previousCostResult.rows.map((row) => [row.product_id, Number(row.unit_cost)]),
    );
    const inputsByBuilding = new Map<
      string,
      { productId: string; quantity: number }[]
    >();
    for (const row of productionInputResult.rows) {
      const inputs = inputsByBuilding.get(row.building_id) ?? [];
      inputs.push({ productId: row.product_id, quantity: row.quantity });
      inputsByBuilding.set(row.building_id, inputs);
    }
    const productionByProduct = new Map<string, {
      quantity: number;
      totalCost: number;
      formulaQuantity: number;
      formulaWorkPoints: number;
      formulaLaborCost: number;
      formulaInputs: Map<string, {
        quantity: number;
        totalCost: number;
        unitCost: number | null;
      }>;
      previousCostQuantity: number;
    }>();
    for (const row of productionResult.rows) {
      const definition = RESIDENCES[row.building_type];
      const productId = row.product_id ?? getSelectedOutputProductId(
        row.building_type,
        row.selected_stock_product_id,
      );
      if (!productId || row.produced <= 0) continue;
      const previousUnitCost = previousCosts.get(productId) ?? null;
      const productionRule = getProductionRuleForBuilding(row.building_type, productId);
      const productionDefinition = productionRule
        ? { ...definition, production: productionRule }
        : definition;
      const calculation = getProductionUnitCostCalculation(
        productionDefinition,
        row.produced,
        row.work_points,
        row.employee_expense,
        inputsByBuilding.get(row.id),
        previousUnitCost,
        (inputProductId) => previousCosts.get(inputProductId) ?? null,
        row.work_points_per_unit,
      );
      if (calculation.unitCost === null) continue;
      const production = productionByProduct.get(productId) ?? {
        quantity: 0,
        totalCost: 0,
        formulaQuantity: 0,
        formulaWorkPoints: 0,
        formulaLaborCost: 0,
        formulaInputs: new Map<string, {
          quantity: number;
          totalCost: number;
          unitCost: number | null;
        }>(),
        previousCostQuantity: 0,
      };
      production.quantity += row.produced;
      production.totalCost += row.produced * calculation.unitCost;
      if (calculation.breakdown) {
        production.formulaQuantity += row.produced;
        production.formulaWorkPoints +=
          row.produced * calculation.breakdown.workPointsPerUnit;
        production.formulaLaborCost +=
          row.produced * calculation.breakdown.laborCostPerUnit;
        for (const input of calculation.breakdown.inputs) {
          if (!input.productId) continue;
          const inputTotal = production.formulaInputs.get(input.productId) ?? {
            quantity: 0,
            totalCost: 0,
            unitCost: input.unitCost,
          };
          inputTotal.quantity += row.produced * input.quantity;
          inputTotal.totalCost += row.produced * input.costPerUnit;
          production.formulaInputs.set(input.productId, inputTotal);
        }
      } else if (previousUnitCost !== null) {
        production.previousCostQuantity += row.produced;
      }
      productionByProduct.set(productId, production);
    }
    const importsByProduct = new Map(
      importResult.rows.map((row) => [
        row.product_id,
        { quantity: Number(row.quantity), expense: Number(row.expense) },
      ]),
    );
    const dayProducts = rowsByDay.get(day);
    for (const [productId, openingStockQuantity] of dayProducts ?? []) {
      const previousUnitCost = previousCosts.get(productId) ?? null;
      const production = productionByProduct.get(productId);
      const imported = importsByProduct.get(productId) ?? { quantity: 0, expense: 0 };
      const productionQuantity = production?.quantity ?? 0;
      const productionUnitCost =
        productionQuantity > 0 && production
          ? production.totalCost / productionQuantity
          : null;
      const estimate = estimateBlendedUnitCost({
        openingStockQuantity: openingStockQuantity ?? 0,
        producedQuantity: productionQuantity,
        productionUnitCost,
        importedQuantity: imported.quantity,
        importExpense: imported.expense,
        previousUnitCost,
      });
      if (estimate.unitCost === null) continue;
      const formulaQuantity = production?.formulaQuantity ?? 0;
      breakdowns.set(productId, {
        calculationDay: day,
        openingStockQuantity,
        productionQuantity,
        productionUnitCost,
        productionFormulaQuantity: formulaQuantity,
        productionWorkPointsPerUnit:
          formulaQuantity > 0 && production
            ? production.formulaWorkPoints / formulaQuantity
            : null,
        productionCostPerWorkPoint:
          formulaQuantity > 0 && production && production.formulaWorkPoints > 0
            ? production.formulaLaborCost / production.formulaWorkPoints
            : null,
        productionLaborCostPerUnit:
          formulaQuantity > 0 && production
            ? production.formulaLaborCost / formulaQuantity
            : null,
        productionInputs:
          formulaQuantity > 0 && production
            ? [...production.formulaInputs].map(([inputProductId, input]) => ({
                productId: inputProductId,
                quantityPerUnit: input.quantity / formulaQuantity,
                unitCost: input.unitCost,
                costPerUnit: input.totalCost / formulaQuantity,
              }))
            : [],
        productionPreviousCostQuantity: production?.previousCostQuantity ?? 0,
        previousUnitCost,
        importedQuantity: imported.quantity,
        importExpense: imported.expense,
        sourceQuantity: estimate.sourceQuantity,
      });
    }
  }
  return breakdowns;
}

// Às 12:00 distribui os trabalhadores e às 00:00 cobra a folha de pagamento dos donos.
async function runDailyEmployment(): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const lockStartedAt = performance.now();
    await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
    const lockWaitMs = performance.now() - lockStartedAt;
    const { rows: stateRows } = await client.query<{
      day: string;
      hour: number;
      last_alloc: string | null;
      last_payroll: string | null;
      last_trade: string | null;
      last_spoilage: string | null;
    }>(
      `SELECT to_char(world_time AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
              EXTRACT(HOUR FROM world_time AT TIME ZONE 'UTC')::int AS hour,
              to_char(last_job_allocation_day, 'YYYY-MM-DD') AS last_alloc,
              to_char(last_payroll_day, 'YYYY-MM-DD') AS last_payroll,
              last_warehouse_trade_slot AS last_trade,
              to_char(last_spoilage_day, 'YYYY-MM-DD') AS last_spoilage
       FROM world_state WHERE id = 1 FOR UPDATE`,
    );
    const state = stateRows[0];
    if (!state) {
      await client.query('ROLLBACK');
      return false;
    }
    await client.query(
      `UPDATE all_buildings
       SET intermittent_hires_today = 0,
           intermittent_unemployed_pool_today = 0,
           intermittent_hiring_day = $1::date
       WHERE intermittent_hiring_day IS DISTINCT FROM $1::date`,
      [state.day],
    );

    const tradeSlot =
      state.hour >= 15 ? `${state.day}T15` : state.hour >= 3 ? `${state.day}T03` : null;
    const tradeUpdateDue =
      tradeSlot !== null && (state.last_trade === null || state.last_trade < tradeSlot);
    const payrollUpdateDue =
      state.last_payroll !== null && state.last_payroll < state.day;
    const openingStocks =
      payrollUpdateDue || tradeUpdateDue
        ? await loadOpeningProductStocks(client)
        : new Map<string, number>();

    let changed = false;
    let productCostUpdateDue = false;
    const performanceCycleId = randomUUID();
    if (state.last_payroll === null) {
      await client.query('UPDATE world_state SET last_payroll_day = $1 WHERE id = 1', [state.day]);
    } else if (state.last_payroll < state.day) {
      productCostUpdateDue = true;
      const payrollCounts = emptyPerformanceCounts();
      const {
        workplaces,
        workers,
        assignmentRows,
        averageTechniques,
        municipalLawsByCityId,
        municipalAccountByCityId,
        minimumWageByCityId,
        wageAfterTaxByWorkplace,
      } = await measurePerformanceStage(
        'folha e aluguel',
        '00:00',
        state.day,
        performanceCycleId,
        payrollCounts,
        async () => {
      const { rows: workplaces } = await client.query<{
        id: string;
        created_by: string;
        city_id: string;
        desired_workers: number;
        wage: number;
        status: ResidentialBuilding['status'];
        active: boolean;
        building_type: ResidenceType;
        building_number: number;
        work_hours_per_day: number;
        work_points_done: number;
        tile_x: number;
        tile_y: number;
        price: number;
        stock: number;
        occupants: number;
        wellbeing: number;
        rent: number;
        residence_production_daily_income: number;
        selected_stock_product_id: string | null;
        school_class_size: number;
        school_min_student_qa: number;
        school_min_teacher_qa: number;
        school_cycle_active: boolean;
      }>(
        `SELECT id, created_by, city_id, desired_workers, wage, status, active, building_type, building_number, work_hours_per_day, work_points_done,
                tile_x, tile_y, price, stock, occupants, wellbeing, rent,
                residence_production_daily_income, selected_stock_product_id,
                school_class_size, school_min_student_qa, school_min_teacher_qa,
                school_cycle_active
         FROM all_buildings
         WHERE active = TRUE`,
      );
      Object.assign(payrollCounts, getPerformanceEntityCounts(workplaces));
      const { rows: assignmentRows } = await client.query<{
        workplace_id: string;
        residence_id: string | null;
        temporary_city_id: string | null;
        count: number;
        residence_wellbeing: number | null;
        temporary_worker_technique: number | null;
      }>(
        `SELECT assignments.workplace_id, assignments.residence_id, assignments.count,
                assignments.temporary_city_id,
                residence.wellbeing::float8 AS residence_wellbeing,
                assignments.temporary_worker_technique::float8 AS temporary_worker_technique
         FROM job_assignments assignments
         LEFT JOIN all_buildings residence ON residence.id = assignments.residence_id
         ORDER BY assignments.workplace_id, assignments.residence_id`,
      );
      const { rows: municipalPolicyRows } = await client.query<{
        city_id: string;
        municipal_laws: unknown;
        account_id: string | null;
        minimum_wage: number;
      }>(
        `SELECT city.id AS city_id, city.municipal_laws, account.account_id,
                city.minimum_wage::float8 AS minimum_wage
         FROM city_assemblies city
         LEFT JOIN municipality_accounts account ON account.city_id = city.id`,
      );
      const municipalLawsByCityId = new Map<string, MunicipalLaws>();
      const municipalAccountByCityId = new Map<string, string>();
      const minimumWageByCityId = new Map<string, number>();
      for (const row of municipalPolicyRows) {
        const laws = parseMunicipalLaws(row.municipal_laws, demandBasicByProduct);
        if (!laws || !row.account_id) {
          throw new Error(`As leis ou a conta municipal de ${row.city_id} são inválidas.`);
        }
        municipalLawsByCityId.set(row.city_id, laws);
        municipalAccountByCityId.set(row.city_id, row.account_id);
        minimumWageByCityId.set(row.city_id, row.minimum_wage);
      }
      const grossWageByWorkplace = new Map<string, number>();
      const wageAfterTaxByWorkplace = new Map<string, number>();
      for (const workplace of workplaces) {
        const fixedWorkers =
          RESIDENCES[workplace.building_type].fixedResidentWorkers === true &&
          workplace.status === 'completed';
        const grossWage = fixedWorkers ? 0 : workplace.wage;
        grossWageByWorkplace.set(workplace.id, grossWage);
        const laws = municipalLawsByCityId.get(workplace.city_id);
        const kind = RESIDENCES[workplace.building_type].kind;
        const taxRate = laws && isMunicipalSalaryTaxEnabled(laws, kind)
          ? MUNICIPAL_SALARY_TAX_RATE
          : 0;
        wageAfterTaxByWorkplace.set(workplace.id, roundCurrency(grossWage * (1 - taxRate)));
      }
      const grossSalaryByCity = new Map<string, number>();
      const incentiveSalaryByCityAndOwner = new Map<string, Map<string, number>>();
      const workplacesById = new Map(workplaces.map((workplace) => [workplace.id, workplace]));
      for (const assignment of assignmentRows) {
        const workplace = workplacesById.get(assignment.workplace_id);
        if (!workplace) {
          throw new Error(`O local de trabalho ${assignment.workplace_id} não foi encontrado.`);
        }
        if (workplace.status !== 'completed') continue;
        const grossSalary = assignment.count * (grossWageByWorkplace.get(workplace.id) ?? 0);
        if (grossSalary <= 0) continue;
        const laws = municipalLawsByCityId.get(workplace.city_id);
        const kind = RESIDENCES[workplace.building_type].kind;
        if (laws && isMunicipalSalaryTaxEnabled(laws, kind)) {
          grossSalaryByCity.set(
            workplace.city_id,
            (grossSalaryByCity.get(workplace.city_id) ?? 0) + grossSalary,
          );
        }
        if (laws && isMunicipalIncentiveEnabled(laws, kind)) {
          const ownerSalaries =
            incentiveSalaryByCityAndOwner.get(workplace.city_id) ?? new Map<string, number>();
          ownerSalaries.set(
            workplace.created_by,
            (ownerSalaries.get(workplace.created_by) ?? 0) + grossSalary,
          );
          incentiveSalaryByCityAndOwner.set(workplace.city_id, ownerSalaries);
        }
      }
      const salaryTaxByMunicipalAccount = new Map<string, number>();
      const salaryTaxIncomeByCity = new Map<string, number>();
      for (const [cityId, grossSalary] of grossSalaryByCity) {
        const accountId = municipalAccountByCityId.get(cityId);
        if (!accountId) throw new Error(`A conta municipal da cidade ${cityId} não foi encontrada.`);
        const salaryTaxIncome = roundCurrency(grossSalary * MUNICIPAL_SALARY_TAX_RATE);
        salaryTaxByMunicipalAccount.set(accountId, salaryTaxIncome);
        salaryTaxIncomeByCity.set(cityId, salaryTaxIncome);
      }
      const incentiveDebitByMunicipalAccount = new Map<string, number>();
      const productionIncentiveExpenseByCity = new Map<string, number>();
      const incentiveCreditByOwner = new Map<string, number>();
      for (const [cityId, salariesByOwner] of incentiveSalaryByCityAndOwner) {
        const accountId = municipalAccountByCityId.get(cityId);
        if (!accountId) throw new Error(`A conta municipal da cidade ${cityId} não foi encontrada.`);
        let cityIncentives = 0;
        for (const [ownerId, grossSalary] of salariesByOwner) {
          const incentive = roundCurrency(grossSalary * MUNICIPAL_BUSINESS_INCENTIVE_RATE);
          cityIncentives = roundCurrency(cityIncentives + incentive);
          incentiveCreditByOwner.set(
            ownerId,
            roundCurrency((incentiveCreditByOwner.get(ownerId) ?? 0) + incentive),
          );
        }
        if (cityIncentives > 0) {
          incentiveDebitByMunicipalAccount.set(accountId, cityIncentives);
          productionIncentiveExpenseByCity.set(cityId, cityIncentives);
        }
      }
      const averageTechniques = mapAverageWorkerTechniques(assignmentRows);
      const completedWorkplaces = workplaces.filter(
        (workplace) => workplace.status === 'completed',
      );
      const completedWorkplaceIds = new Set(
        completedWorkplaces.map((workplace) => workplace.id),
      );
      const owed = getPayroll(
        completedWorkplaces.map((row) => ({
          id: row.id,
          ownerId: row.created_by,
          wage: grossWageByWorkplace.get(row.id) ?? 0,
        })),
        assignmentRows.map((row) => ({
          workplaceId: row.workplace_id,
          count: row.count,
        })).filter((assignment) => completedWorkplaceIds.has(assignment.workplaceId)),
      );
      await applyWalletBatch(client, owed, 'debit');
      await applyWalletBatch(client, salaryTaxByMunicipalAccount, 'credit');
      await applyWalletBatch(client, incentiveDebitByMunicipalAccount, 'debit');
      await applyWalletBatch(client, incentiveCreditByOwner, 'credit');
      const payrollLawFinanceCityIds = [...new Set([
        ...salaryTaxIncomeByCity.keys(),
        ...productionIncentiveExpenseByCity.keys(),
      ])];
      if (payrollLawFinanceCityIds.length > 0) {
        await client.query(
          `INSERT INTO municipal_law_finance_history
             (city_id, day, salary_tax_income, production_incentive_expense)
           SELECT changes.city_id, $4::date, changes.salary_tax_income,
                  changes.production_incentive_expense
           FROM UNNEST($1::uuid[], $2::numeric[], $3::numeric[])
             AS changes(city_id, salary_tax_income, production_incentive_expense)
           ON CONFLICT (city_id, day) DO UPDATE
           SET salary_tax_income = EXCLUDED.salary_tax_income,
               production_incentive_expense = EXCLUDED.production_incentive_expense`,
          [
            payrollLawFinanceCityIds,
            payrollLawFinanceCityIds.map((cityId) => salaryTaxIncomeByCity.get(cityId) ?? 0),
            payrollLawFinanceCityIds.map(
              (cityId) => productionIncentiveExpenseByCity.get(cityId) ?? 0,
            ),
            state.day,
          ],
        );
      }
      if (salaryTaxByMunicipalAccount.size > 0 || incentiveCreditByOwner.size > 0) {
        changed = true;
      }
      // Work Points diários das obras: cada funcionário contribui conforme a carga horária.
      const workers = new Map<string, number>();
      for (const row of assignmentRows) {
        workers.set(row.workplace_id, (workers.get(row.workplace_id) ?? 0) + row.count);
      }
      const rentIncomeByOwner = new Map<string, number>();
      const rentEntries: { id: string; occupants: number; rent: number; revenue: number }[] = [];
      for (const residence of workplaces) {
        if (
          residence.status !== 'completed' ||
          getResidenceDefinition(residence.building_type)?.kind !== 'residence' ||
          getResidenceDefinition(residence.building_type)?.chargesRent === false
        ) continue;
        const revenue = calculateDailyRentRevenue(residence.occupants, residence.rent);
        rentEntries.push({
          id: residence.id,
          occupants: residence.occupants,
          rent: residence.rent,
          revenue,
        });
        if (revenue > 0) {
          rentIncomeByOwner.set(
            residence.created_by,
            roundCurrency((rentIncomeByOwner.get(residence.created_by) ?? 0) + revenue),
          );
        }
      }
      if (rentEntries.length > 0) {
        await client.query(
          `INSERT INTO residence_rent_history
             (building_id, day, occupants, rent_per_person, rent_revenue)
           SELECT batch.building_id, $1::date, batch.occupants, batch.rent, batch.revenue
           FROM UNNEST(
             $2::uuid[], $3::integer[], $4::numeric[], $5::numeric[]
           ) AS batch(building_id, occupants, rent, revenue)
           WHERE TRUE
           ON CONFLICT (building_id, day) DO UPDATE
           SET occupants = EXCLUDED.occupants,
               rent_per_person = EXCLUDED.rent_per_person,
               rent_revenue = EXCLUDED.rent_revenue`,
          [
            state.day,
            rentEntries.map((entry) => entry.id),
            rentEntries.map((entry) => entry.occupants),
            rentEntries.map((entry) => entry.rent),
            rentEntries.map((entry) => entry.revenue),
          ],
        );
      }
      await applyWalletBatch(client, rentIncomeByOwner, 'credit');
      if (rentIncomeByOwner.size > 0) {
        changed = true;
      }
      if (workplaces.length > 0) {
        await client.query(
          `INSERT INTO building_payroll_history (building_id, day, employee_expense)
           SELECT batch.building_id, $1::date, batch.employee_expense
           FROM UNNEST($2::uuid[], $3::numeric[])
             AS batch(building_id, employee_expense)
           WHERE TRUE
           ON CONFLICT (building_id, day)
           DO UPDATE SET employee_expense = EXCLUDED.employee_expense`,
          [
            state.day,
            workplaces.map((building) => building.id),
            workplaces.map((building) =>
              roundCurrency((workers.get(building.id) ?? 0) * (grossWageByWorkplace.get(building.id) ?? 0)),
            ),
          ],
        );
      }
      const warehousePayroll = workplaces.filter(
        (building) => getResidenceDefinition(building.building_type)?.kind === 'warehouse',
      );
      if (warehousePayroll.length > 0) {
        await client.query(
          `INSERT INTO warehouse_payroll_history (building_id, day, employee_expense)
           SELECT batch.building_id, $1::date, batch.employee_expense
           FROM UNNEST($2::uuid[], $3::numeric[])
             AS batch(building_id, employee_expense)
           WHERE TRUE
           ON CONFLICT (building_id, day)
           DO UPDATE SET employee_expense = EXCLUDED.employee_expense`,
          [
            state.day,
            warehousePayroll.map((warehouse) => warehouse.id),
            warehousePayroll.map((warehouse) =>
              roundCurrency((workers.get(warehouse.id) ?? 0) * warehouse.wage),
            ),
          ],
        );
      }
      return {
        workplaces,
        workers,
        assignmentRows,
        averageTechniques,
        municipalLawsByCityId,
        municipalAccountByCityId,
        minimumWageByCityId,
        wageAfterTaxByWorkplace,
      };
        },
        lockWaitMs,
        false,
        3,
      );
      // Falhas na economia (vendas, produção, transporte) não devem desfazer folha e obras do dia.
      await client.query('SAVEPOINT daily_economy');
      // Cada etapa tem seu próprio savepoint: uma falha nas vendas ou no transporte não desfaz a produção.
      const runStage = async (name: string, stage: () => Promise<void>): Promise<boolean> =>
        measurePerformanceStage(name, '00:00', state.day, performanceCycleId, payrollCounts, async () => {
        await client.query('SAVEPOINT economy_stage');
        try {
          await stage();
          await client.query('RELEASE SAVEPOINT economy_stage');
          return true;
        } catch (stageError) {
          await client.query('ROLLBACK TO SAVEPOINT economy_stage');
          console.error(`Falha na economia diária (${name}):`, stageError);
          return false;
        }
      }, 0, true);
      try {
      const marketAveragePrices = new Map<string, number>();
      const averageCityIncomeByCityId = new Map<string, number>();
      const averageCitySalaryByCityId = new Map<string, number>();
      const lowestWarehousePurchasePrices = new Map<string, number>();
      await runStage('vendas', async () => {
      // Vendas da Cesta Básica: capacidade diária vem dos Work Points das lojas.
      const wageOf = new Map(
        workplaces.map((row) => [
          row.id,
          wageAfterTaxByWorkplace.get(row.id) ?? row.wage,
        ]),
      );
      const employedResidents = new Map<string, number>();
      for (const assignment of assignmentRows) {
        if (assignment.residence_id === null) continue;
        employedResidents.set(
          assignment.residence_id,
          (employedResidents.get(assignment.residence_id) ?? 0) + assignment.count,
        );
      }
      const employeesByWorkplace = new Map<string, number>();
      for (const assignment of assignmentRows) {
        employeesByWorkplace.set(
          assignment.workplace_id,
          (employeesByWorkplace.get(assignment.workplace_id) ?? 0) + assignment.count,
        );
      }
      const salaryWorkplacesByCityId = new Map<string, EmploymentSummaryWorkplace[]>();
      for (const workplace of workplaces) {
        const cityWorkplaces = salaryWorkplacesByCityId.get(workplace.city_id) ?? [];
        cityWorkplaces.push({
          type: workplace.building_type,
          wage: workplace.wage,
          desiredWorkers: workplace.desired_workers,
          status: workplace.status,
          employed: employeesByWorkplace.get(workplace.id) ?? 0,
        });
        salaryWorkplacesByCityId.set(workplace.city_id, cityWorkplaces);
      }
      for (const [cityId, cityWorkplaces] of salaryWorkplacesByCityId) {
        const employment = getEmploymentSummary(cityWorkplaces);
        const minimumWage = minimumWageByCityId.get(cityId);
        if (minimumWage === undefined) {
          throw new Error(`O salário mínimo da cidade ${cityId} não foi encontrado.`);
        }
        averageCitySalaryByCityId.set(
          cityId,
          employment.employed > 0 ? employment.averageWage : minimumWage,
        );
      }
      const incomeByEmployedResident = getAverageIncomes(
        [...employedResidents.keys()].map((id) => ({ id })),
        wageOf,
        assignmentRows.flatMap((row) => row.residence_id === null ? [] : [{
          workplaceId: row.workplace_id,
          residenceId: row.residence_id,
          count: row.count,
        }]),
      );
      for (const building of workplaces) {
        if (isFixedProductionResidence(building.building_type)) {
          incomeByEmployedResident.set(
            building.id,
            building.residence_production_daily_income,
          );
        }
      }
      const cityIncomeTotals = new Map<string, { income: number; employees: number }>();
      for (const building of workplaces) {
        if (getResidenceDefinition(building.building_type)?.kind !== 'residence') continue;
        const employees = employedResidents.get(building.id) ?? 0;
        if (employees === 0) continue;
        const totals = cityIncomeTotals.get(building.city_id) ?? { income: 0, employees: 0 };
        totals.income += (incomeByEmployedResident.get(building.id) ?? 0) * employees;
        totals.employees += employees;
        cityIncomeTotals.set(building.city_id, totals);
      }
      const cityAverageIncomeById = new Map(
        [...cityIncomeTotals].map(([cityId, totals]) => [
          cityId,
          totals.employees > 0 ? totals.income / totals.employees : 0,
        ]),
      );
      for (const [cityId, income] of cityAverageIncomeById) {
        averageCityIncomeByCityId.set(cityId, income);
      }
      const completedHomes = workplaces.filter(
        (building) =>
          building.status === 'completed' &&
          getResidenceDefinition(building.building_type)?.kind === 'residence',
      );
      const populationByCity = new Map<string, number>();
      for (const home of completedHomes) {
        populationByCity.set(
          home.city_id,
          (populationByCity.get(home.city_id) ?? 0) + home.occupants,
        );
      }
      const educationLawCityIds = [...municipalLawsByCityId]
        .filter(([, laws]) =>
          laws.studyIncentive.active || laws.subsidizedChildrenBooks,
        )
        .map(([cityId]) => cityId);
      const studyingPopulationByCityId = new Map<string, number>();
      const schoolIStudentsByCityId = new Map<string, number>();
      const studyingDependentsByResidenceId = new Map<string, number>();
      if (educationLawCityIds.length > 0) {
        const { rows: studyingPopulationRows } = await client.query<{
          city_id: string;
          residence_id: string;
          students: number;
          school_i_students: number;
        }>(
          `SELECT home.city_id, progress.residence_id,
                  COALESCE(SUM(progress.students), 0)::int AS students,
                  COALESCE(
                    SUM(progress.students) FILTER (
                      WHERE school.building_type = 'school_i' AND school.status = 'completed'
                    ),
                    0
                  )::int AS school_i_students
           FROM school_student_progress progress
           JOIN all_buildings home ON home.id = progress.residence_id
           JOIN all_buildings school
             ON school.id = progress.school_id
            AND school.school_cycle_active = true
           WHERE home.status = 'completed'
             AND home.city_id = ANY($1::uuid[])
           GROUP BY home.city_id, progress.residence_id`,
          [educationLawCityIds],
        );
        for (const row of studyingPopulationRows) {
          studyingPopulationByCityId.set(
            row.city_id,
            (studyingPopulationByCityId.get(row.city_id) ?? 0) + row.students,
          );
          schoolIStudentsByCityId.set(
            row.city_id,
            (schoolIStudentsByCityId.get(row.city_id) ?? 0) + row.school_i_students,
          );
          studyingDependentsByResidenceId.set(row.residence_id, row.students);
        }
      }

      const restrictionCostsByMunicipalAccount = new Map<string, number>();
      const restrictionCostsByCity = new Map<string, number>();
      const studyIncentiveCostsByMunicipalAccount = new Map<string, number>();
      const studyIncentiveCostsByCity = new Map<string, number>();
      const subsidizedBooksCostsByMunicipalAccount = new Map<string, number>();
      const subsidizedBooksCostsByCity = new Map<string, number>();
      const maximumConsumptionPerPersonByCity =
        new Map<string, ReadonlyMap<string, number>>();
      for (const [cityId, laws] of municipalLawsByCityId) {
        const accountId = municipalAccountByCityId.get(cityId);
        if (laws.foodRestriction.active) {
          if (!accountId) {
            throw new Error(`A conta municipal da cidade ${cityId} não foi encontrada.`);
          }
          const dailyCost = getMunicipalFoodRestrictionDailyCost(
            cityAverageIncomeById.get(cityId) ?? 0,
            populationByCity.get(cityId) ?? 0,
          );
          if (dailyCost > 0) {
            restrictionCostsByMunicipalAccount.set(accountId, dailyCost);
            restrictionCostsByCity.set(cityId, dailyCost);
          }
          maximumConsumptionPerPersonByCity.set(
            cityId,
            new Map(Object.entries(laws.foodRestriction.maximumConsumptionPerPerson)),
          );
        }
        if (laws.studyIncentive.active || laws.subsidizedChildrenBooks) {
          if (!accountId) {
            throw new Error(`A conta municipal da cidade ${cityId} não foi encontrada.`);
          }
          if (laws.studyIncentive.active) {
            const studyIncentiveCost = getMunicipalStudyIncentiveDailyCost(
              cityAverageIncomeById.get(cityId) ?? 0,
              studyingPopulationByCityId.get(cityId) ?? 0,
              laws.studyIncentive.level,
            );
            if (studyIncentiveCost > 0) {
              studyIncentiveCostsByMunicipalAccount.set(accountId, studyIncentiveCost);
              studyIncentiveCostsByCity.set(cityId, studyIncentiveCost);
            }
          }
          if (laws.subsidizedChildrenBooks) {
            const booksCost = getMunicipalSubsidizedBooksDailyCost(
              cityAverageIncomeById.get(cityId) ?? 0,
              schoolIStudentsByCityId.get(cityId) ?? 0,
            );
            if (booksCost > 0) {
              subsidizedBooksCostsByMunicipalAccount.set(accountId, booksCost);
              subsidizedBooksCostsByCity.set(cityId, booksCost);
            }
          }
        }
      }
      await applyWalletBatch(client, restrictionCostsByMunicipalAccount, 'debit');
      await applyWalletBatch(client, studyIncentiveCostsByMunicipalAccount, 'debit');
      await applyWalletBatch(client, subsidizedBooksCostsByMunicipalAccount, 'debit');
      if (
        restrictionCostsByMunicipalAccount.size > 0 ||
        studyIncentiveCostsByMunicipalAccount.size > 0 ||
        subsidizedBooksCostsByMunicipalAccount.size > 0
      ) changed = true;

      const supplementRequestsByCity = new Map<
        string,
        { residenceId: string; ownerId: string; amount: number }[]
      >();
      for (const home of completedHomes) {
        if (home.occupants <= 0) continue;
        const law = municipalLawsByCityId.get(home.city_id)?.incomeSupplement;
        if (!law?.active) continue;
        const employed = employedResidents.get(home.id) ?? 0;
        const householdIncome = isFixedProductionResidence(home.building_type)
          ? home.residence_production_daily_income * home.occupants
          : (incomeByEmployedResident.get(home.id) ?? 0) * employed;
        const amount = getMunicipalIncomeSupplement(
          law.dailyIncomeThreshold,
          householdIncome,
          home.occupants,
        );
        if (amount <= 0) continue;
        const requests = supplementRequestsByCity.get(home.city_id) ?? [];
        requests.push({
          residenceId: home.id,
          ownerId: home.created_by,
          amount,
        });
        supplementRequestsByCity.set(home.city_id, requests);
      }
      const supplementDebitsByMunicipalAccount = new Map<string, number>();
      const supplementExpenseByCity = new Map<string, number>();
      const supplementCreditsByOwner = new Map<string, number>();
      const supplementByResidence = new Map<string, number>();
      const supplementedResidenceIds = new Set<string>();
      if (supplementRequestsByCity.size > 0) {
        const accountIds = [...municipalAccountByCityId.values()];
        const { rows: municipalWalletRows } = await client.query<{
          user_id: string;
          balance: string;
        }>(
          `SELECT user_id, balance::text
           FROM player_wallets
           WHERE user_id = ANY($1::text[])
           FOR UPDATE`,
          [accountIds],
        );
        const balanceByAccount = new Map(
          municipalWalletRows.map((row) => [row.user_id, Number(row.balance)]),
        );
        for (const [cityId, requests] of supplementRequestsByCity) {
          const accountId = municipalAccountByCityId.get(cityId);
          if (!accountId) throw new Error(`A conta municipal da cidade ${cityId} não foi encontrada.`);
          const balance = balanceByAccount.get(accountId);
          if (balance === undefined || !Number.isFinite(balance)) {
            throw new Error(`O saldo da conta municipal da cidade ${cityId} é inválido.`);
          }
          const requestedAmount = roundCurrency(
            requests.reduce((total, request) => total + request.amount, 0),
          );
          const availableAmount = Math.min(requestedAmount, Math.max(0, balance));
          if (availableAmount <= 0) continue;
          const allocations = allocateCurrencyByWeight(
            availableAmount,
            requests.map((request) => ({
              id: request.residenceId,
              weight: request.amount,
            })),
          );
          let cityPayout = 0;
          for (const request of requests) {
            const payout = allocations.get(request.residenceId) ?? 0;
            if (payout <= 0) continue;
            cityPayout = roundCurrency(cityPayout + payout);
            supplementCreditsByOwner.set(
              request.ownerId,
              roundCurrency((supplementCreditsByOwner.get(request.ownerId) ?? 0) + payout),
            );
            supplementByResidence.set(
              request.residenceId,
              payout,
            );
            supplementedResidenceIds.add(request.residenceId);
          }
          if (cityPayout > 0) {
            supplementDebitsByMunicipalAccount.set(accountId, cityPayout);
            supplementExpenseByCity.set(cityId, cityPayout);
          }
        }
      }
      await applyWalletBatch(client, supplementDebitsByMunicipalAccount, 'debit');
      await applyWalletBatch(client, supplementCreditsByOwner, 'credit');
      const salesLawFinanceCityIds = [...new Set([
        ...restrictionCostsByCity.keys(),
        ...studyIncentiveCostsByCity.keys(),
        ...subsidizedBooksCostsByCity.keys(),
        ...supplementExpenseByCity.keys(),
      ])];
      if (salesLawFinanceCityIds.length > 0) {
        await client.query(
          `INSERT INTO municipal_law_finance_history
             (city_id, day, food_restriction_expense, income_supplement_expense,
              study_incentive_expense, subsidized_books_expense)
           SELECT changes.city_id, $6::date, changes.food_restriction_expense,
                  changes.income_supplement_expense, changes.study_incentive_expense,
                  changes.subsidized_books_expense
           FROM UNNEST(
             $1::uuid[], $2::numeric[], $3::numeric[], $4::numeric[], $5::numeric[]
           )
             AS changes(city_id, food_restriction_expense, income_supplement_expense,
                        study_incentive_expense, subsidized_books_expense)
           ON CONFLICT (city_id, day) DO UPDATE
           SET food_restriction_expense = EXCLUDED.food_restriction_expense,
               income_supplement_expense = EXCLUDED.income_supplement_expense,
               study_incentive_expense = EXCLUDED.study_incentive_expense,
               subsidized_books_expense = EXCLUDED.subsidized_books_expense`,
          [
            salesLawFinanceCityIds,
            salesLawFinanceCityIds.map((cityId) => restrictionCostsByCity.get(cityId) ?? 0),
            salesLawFinanceCityIds.map((cityId) => supplementExpenseByCity.get(cityId) ?? 0),
            salesLawFinanceCityIds.map((cityId) => studyIncentiveCostsByCity.get(cityId) ?? 0),
            salesLawFinanceCityIds.map((cityId) => subsidizedBooksCostsByCity.get(cityId) ?? 0),
            state.day,
          ],
        );
      }
      const consumersByResidenceId = new Map<string, number>();
      const consumptionIncomeByResidenceId = new Map<string, number>();
      for (const home of completedHomes) {
        const employed = employedResidents.get(home.id) ?? 0;
        const laws = municipalLawsByCityId.get(home.city_id);
        const studyIncentive = laws?.studyIncentive;
        let consumers = employed;
        let averageIncome = incomeByEmployedResident.get(home.id) ?? 0;
        if (studyIncentive?.active) {
          const studyIncome = getMunicipalStudyIncentiveHouseholdIncome(
            averageIncome,
            employed,
            studyingDependentsByResidenceId.get(home.id) ?? 0,
            cityAverageIncomeById.get(home.city_id) ?? 0,
            studyIncentive.level,
          );
          consumers = studyIncome.consumers;
          averageIncome = studyIncome.averageIncome;
        }
        if (consumers > 0) {
          averageIncome += (supplementByResidence.get(home.id) ?? 0) / consumers;
        }
        consumersByResidenceId.set(home.id, consumers);
        consumptionIncomeByResidenceId.set(home.id, averageIncome);
      }
      if (supplementDebitsByMunicipalAccount.size > 0) changed = true;

      const shopWorkplaces = workplaces.filter(
        (row) =>
          row.status === 'completed' &&
          getResidenceDefinition(row.building_type)?.kind === 'shop' &&
          getResidenceDefinition(row.building_type)?.stockProductId,
      );
      const shops = shopWorkplaces.map((row) => {
        const definition = getResidenceDefinition(row.building_type);
        if (!definition?.stockProductId) {
          throw new Error(`A loja ${row.id} não tem produto de venda configurado.`);
        }
        return {
          id: row.id,
          ownerId: row.created_by,
          cityId: row.city_id,
          productId: definition.stockProductId,
          type: row.building_type,
          x: row.tile_x,
          y: row.tile_y,
          price: row.price,
          stock: row.stock,
          wage: row.wage,
          workers: workers.get(row.id) ?? 0,
          capacity: getShopSalesCapacity(
            row.building_type,
            (workers.get(row.id) ?? 0) *
              getDailyWorkPoints(
                row.work_hours_per_day,
                RESIDENCE_STATS.health,
                averageTechniques.get(row.id) ?? 10,
              ),
            workers.get(row.id) ?? 0,
          ),
        };
      });
      const shopTypes = [...new Set(shopWorkplaces.map((shop) => shop.building_type))];
      const { rows: monthlySalesRows } = shopTypes.length
        ? await client.query<{
            city_id: string;
            building_type: ResidenceType;
            units_sold: number;
            sale_price: number;
          }>(
            `SELECT shop.city_id, shop.building_type, history.units_sold, history.sale_price
             FROM commerce_history history
             JOIN all_buildings shop ON shop.id = history.building_id
             WHERE history.day >= $1::date - $3::integer
               AND history.day < $1::date
               AND shop.status = 'completed'
               AND shop.building_type = ANY($2::text[])`,
            [state.day, shopTypes, GAME_RULES.consumption.averagePriceWindowDays],
          )
        : { rows: [] };
      const monthlySales: CityProductSale[] = monthlySalesRows.flatMap((row) => {
        const productId = getResidenceDefinition(row.building_type)?.stockProductId;
        return productId
          ? [{
              cityId: row.city_id,
              productId,
              unitsSold: row.units_sold,
              price: row.sale_price,
            }]
          : [];
      });
      const averagePrices = getCityProductAveragePrices(shops, monthlySales);
      for (const [key, price] of averagePrices) marketAveragePrices.set(key, price);
      const homes = workplaces
        .filter(
          (row) =>
            row.status === 'completed' &&
            getResidenceDefinition(row.building_type)?.kind === 'residence' &&
            row.occupants > 0,
        )
        .map((row) => ({
          id: row.id,
          ownerId: row.created_by,
          cityId: row.city_id,
          type: row.building_type,
          x: row.tile_x,
          y: row.tile_y,
          consumers: consumersByResidenceId.get(row.id) ?? 0,
          averageIncome: consumptionIncomeByResidenceId.get(row.id) ?? 0,
          wellbeing: row.wellbeing,
        }));
      const populationByResidence = new Map(
        workplaces.map((building) => [building.id, building.occupants]),
      );
      const sold = new Map<string, number>();
      const bought = new Map<string, { quantity: number; spent: number }>();
      const shopPrice = new Map(shops.map((shop) => [shop.id, shop.price]));
      const salesPlan = planShopSalesDetailed(
        homes,
        shops,
        demandBasicByProduct,
        averagePrices,
        Math.random,
        monthlySales,
        { maximumConsumptionPerPersonByCity },
      );
      const desiredConsumptionByResidence = new Map(
        salesPlan.desiredConsumption.map((entry) => [
          `${entry.residenceId}\u0000${entry.productId}`,
          entry.quantity,
        ]),
      );
      for (const purchase of salesPlan.purchases) {
        sold.set(purchase.shopId, (sold.get(purchase.shopId) ?? 0) + purchase.quantity);
        const key = `${purchase.residenceId}\u0000${purchase.productId}`;
        const total = bought.get(key) ?? { quantity: 0, spent: 0 };
        total.quantity += purchase.quantity;
        total.spent = roundCurrency(
          total.spent + purchase.quantity * (shopPrice.get(purchase.shopId) ?? 0),
        );
        bought.set(key, total);
      }
      const consumptionEntries: {
        buildingId: string;
        productId: string;
        quantity: number;
        desiredQuantity: number;
        spent: number;
        occupants: number;
        consumers: number;
      }[] = [];
      for (const home of homes) {
        for (const productId of demandBasicByProduct.keys()) {
          const total = bought.get(`${home.id}\u0000${productId}`) ?? {
            quantity: 0,
            spent: 0,
          };
          consumptionEntries.push({
            buildingId: home.id,
            productId,
            quantity: total.quantity,
            desiredQuantity:
              desiredConsumptionByResidence.get(`${home.id}\u0000${productId}`) ?? 0,
            spent: total.spent,
            occupants: populationByResidence.get(home.id) ?? 0,
            consumers: home.consumers,
          });
        }
      }
      if (consumptionEntries.length > 0) {
        await client.query(
          `INSERT INTO residence_consumption
             (building_id, product_id, day, quantity, desired_quantity, spent, occupants, consumers)
           SELECT batch.building_id, batch.product_id, $1::date,
                  batch.quantity, batch.desired_quantity, batch.spent,
                  batch.occupants, batch.consumers
           FROM UNNEST(
             $2::uuid[], $3::text[], $4::double precision[],
             $5::double precision[], $6::numeric[], $7::integer[], $8::integer[]
           ) AS batch(
             building_id, product_id, quantity, desired_quantity, spent, occupants, consumers
           )
           WHERE TRUE
           ON CONFLICT (building_id, product_id, day) DO UPDATE
           SET quantity = residence_consumption.quantity + EXCLUDED.quantity,
               desired_quantity = COALESCE(residence_consumption.desired_quantity, 0)
                 + EXCLUDED.desired_quantity,
               spent = residence_consumption.spent + EXCLUDED.spent,
               occupants = EXCLUDED.occupants,
               consumers = EXCLUDED.consumers`,
          [
            state.day,
            consumptionEntries.map((entry) => entry.buildingId),
            consumptionEntries.map((entry) => entry.productId),
            consumptionEntries.map((entry) => entry.quantity),
            consumptionEntries.map((entry) => entry.desiredQuantity),
            consumptionEntries.map((entry) => entry.spent),
            consumptionEntries.map((entry) => entry.occupants),
            consumptionEntries.map((entry) => entry.consumers),
          ],
        );
      }
      const completedResidences = workplaces.filter(
        (building) =>
          building.active &&
          building.status === 'completed' &&
          getResidenceDefinition(building.building_type)?.kind === 'residence',
      );
      if (completedResidences.length > 0) {
        const { rows: consumptionRows } = await client.query<{
          building_id: string;
          product_id: string;
          quantity: number;
          consumer_days: number;
        }>(
          `SELECT building_id, product_id,
                  COALESCE(SUM(quantity) FILTER (WHERE consumers IS NOT NULL), 0)::float8 AS quantity,
                  COALESCE(SUM(consumers), 0)::float8 AS consumer_days
           FROM residence_consumption
           WHERE building_id = ANY($2::uuid[])
             AND day >= $1::date - 29 AND day <= $1::date
           GROUP BY building_id, product_id`,
          [state.day, completedResidences.map((building) => building.id)],
        );
        const consumptionByResidence = new Map<string, ResidenceProductConsumption[]>();
        for (const row of consumptionRows) {
          const records = consumptionByResidence.get(row.building_id) ?? [];
          records.push({
            productId: row.product_id,
            quantity: row.quantity,
            consumerDays: row.consumer_days,
          });
          consumptionByResidence.set(row.building_id, records);
        }
        const wellbeingUpdates = completedResidences.map((building) => {
          const laws = municipalLawsByCityId.get(building.city_id);
          const breakdown = calculateResidenceWellbeingBreakdown(
            state.day,
            consumptionByResidence.get(building.id) ?? [],
            demandBasicByProduct,
            laws?.foodRestriction.active ?? false,
            laws?.incomeSupplement.active ?? false,
            supplementedResidenceIds.has(building.id),
          );
          return {
            id: building.id,
            wellbeing: breakdown.totalWellbeing,
            breakdown,
          };
        });
        const { rowCount } = await client.query(
          `UPDATE all_buildings AS building
           SET wellbeing = changes.wellbeing,
               wellbeing_breakdown = changes.breakdown
           FROM jsonb_to_recordset($1::jsonb) AS changes(
             id uuid, wellbeing double precision, breakdown jsonb
           )
           WHERE building.id = changes.id
             AND (
               building.wellbeing IS DISTINCT FROM changes.wellbeing OR
               building.wellbeing_breakdown IS DISTINCT FROM changes.breakdown
             )`,
          [
            JSON.stringify(wellbeingUpdates),
          ],
        );
        if (rowCount !== null && rowCount > 0) changed = true;
      }
      const stockSales = shops
        .map((shop) => ({ id: shop.id, quantity: sold.get(shop.id) ?? 0 }))
        .filter((sale) => sale.quantity > 0);
      if (stockSales.length > 0) {
        await client.query(
          `UPDATE all_buildings building
           SET stock = building.stock - sales.quantity
           FROM UNNEST($1::uuid[], $2::integer[]) AS sales(id, quantity)
           WHERE building.id = sales.id`,
          [stockSales.map((sale) => sale.id), stockSales.map((sale) => sale.quantity)],
        );
        changed = true;
      }
      const shopRevenueByOwner = new Map<string, number>();
      const { rows: warehouseAveragePriceRows } = shops.length > 0
        ? await client.query<{
            city_id: string;
            product_id: string;
            average_unit_cost: number;
          }>(
            `SELECT seller.city_id, setting.product_id,
                    SUM(setting.price::numeric * available.quantity)
                      / NULLIF(SUM(available.quantity), 0) AS average_unit_cost
             FROM all_buildings seller
             JOIN warehouse_product_settings setting
               ON setting.building_id = seller.id
             JOIN warehouse_stock stock
               ON stock.building_id = seller.id
              AND stock.product_id = setting.product_id
             LEFT JOIN LATERAL (
               SELECT COALESCE(SUM(reservation.quantity), 0)::int AS quantity
               FROM export_import_offer_reservations reservation
               JOIN export_import_offers offer
                 ON offer.id = reservation.offer_id
                AND offer.status = 'open' AND offer.remaining_quantity > 0
               WHERE reservation.source_building_id = seller.id
                 AND offer.product_id = setting.product_id
             ) reserved ON TRUE
             CROSS JOIN LATERAL (
               SELECT GREATEST(
                 stock.quantity - COALESCE(reserved.quantity, 0) - setting.minimum_stock,
                 0
               )::numeric AS quantity
             ) available
             WHERE seller.city_id = ANY($1::uuid[])
               AND seller.building_type IN ('warehouse', 'silo')
               AND seller.status = 'completed'
               AND setting.mode = 'sell'
               AND available.quantity > 0
             GROUP BY seller.city_id, setting.product_id`,
            [[...new Set(shops.map((shop) => shop.cityId))]],
          )
        : { rows: [] };
      const warehouseAveragePrices = new Map(
        warehouseAveragePriceRows.map((row) => [
          `${row.city_id}\u0000${row.product_id}`,
          Number(row.average_unit_cost),
        ]),
      );
      const ruralIncomeCityIds = [
        ...new Set(
          workplaces
            .filter(
              (building) =>
                building.building_type !== 'chacara' &&
                isFixedProductionResidence(building.building_type),
            )
            .map((building) => building.city_id),
        ),
      ];
      const { rows: warehousePurchasePriceRows } = ruralIncomeCityIds.length > 0
        ? await client.query<{
            city_id: string;
            product_id: string;
            minimum_purchase_price: number;
          }>(
            `SELECT warehouse.city_id, setting.product_id,
                    MIN(setting.price)::float8 AS minimum_purchase_price
             FROM all_buildings warehouse
             JOIN warehouse_product_settings setting
               ON setting.building_id = warehouse.id
             WHERE warehouse.city_id = ANY($1::uuid[])
               AND warehouse.building_type IN ('warehouse', 'silo')
               AND warehouse.status = 'completed'
               AND setting.mode = 'buy'
               AND setting.product_id = ANY($2::text[])
             GROUP BY warehouse.city_id, setting.product_id`,
            [ruralIncomeCityIds, [...RURAL_RESIDENCE_INCOME_PRODUCT_IDS]],
          )
        : { rows: [] };
      for (const row of warehousePurchasePriceRows) {
        lowestWarehousePurchasePrices.set(
          getCityProductKey(row.city_id, row.product_id),
          Number(row.minimum_purchase_price),
        );
      }
      const commerceHistoryEntries = shops.map((shop) => {
        const quantity = sold.get(shop.id) ?? 0;
        const productId = getResidenceDefinition(shop.type)?.stockProductId;
        if (!productId) {
          throw new Error(`O comércio ${shop.id} não tem produto de estoque configurado.`);
        }
        if (quantity > 0 && shop.ownerId) {
          const revenue = roundCurrency(quantity * shop.price);
          shopRevenueByOwner.set(
            shop.ownerId,
            roundCurrency((shopRevenueByOwner.get(shop.ownerId) ?? 0) + revenue),
          );
        }
        return {
          id: shop.id,
          averageUnitCost: warehouseAveragePrices.get(`${shop.cityId}\u0000${productId}`) ?? null,
          ...getShopDailyFinancials(shop.wage, shop.workers, quantity, shop.price),
        };
      });
      await applyWalletBatch(client, shopRevenueByOwner, 'credit');
      if (commerceHistoryEntries.length > 0) {
        await client.query(
          `INSERT INTO commerce_history
             (building_id, day, employee_expense, product_expense, units_sold,
              average_unit_cost, sale_price)
           SELECT batch.building_id, $1::date, batch.employee_expense,
                  batch.product_expense, batch.units_sold,
                  batch.average_unit_cost, batch.sale_price
           FROM UNNEST(
             $2::uuid[], $3::numeric[], $4::numeric[],
             $5::integer[], $6::numeric[], $7::numeric[]
           ) AS batch(
             building_id, employee_expense, product_expense, units_sold,
             average_unit_cost, sale_price
           )
           WHERE TRUE
           ON CONFLICT (building_id, day) DO UPDATE
           SET employee_expense = EXCLUDED.employee_expense,
               product_expense = EXCLUDED.product_expense,
               units_sold = EXCLUDED.units_sold,
               average_unit_cost = EXCLUDED.average_unit_cost,
               sale_price = EXCLUDED.sale_price`,
          [
            state.day,
            commerceHistoryEntries.map((entry) => entry.id),
            commerceHistoryEntries.map((entry) => entry.employeeExpense),
            commerceHistoryEntries.map((entry) => entry.productExpense),
            commerceHistoryEntries.map((entry) => entry.unitsSold),
            commerceHistoryEntries.map((entry) => entry.averageUnitCost),
            commerceHistoryEntries.map((entry) => entry.salePrice),
          ],
        );
      }
      await client.query(
        'DELETE FROM commerce_history WHERE day < $1::date - $2::integer',
        [state.day, Math.max(LEADERBOARD_HISTORY_DAYS - 1, GAME_RULES.consumption.averagePriceWindowDays)],
      );
      await runStage('ensino', async () => {
        const workplaceById = new Map(workplaces.map((building) => [building.id, building]));
        const schoolBuildings = workplaces.flatMap((building) =>
          building.status === 'completed' && isSchoolType(building.building_type)
            ? [{
                id: building.id,
                cityId: building.city_id,
                ownerId: building.created_by,
                type: building.building_type,
                x: building.tile_x,
                y: building.tile_y,
                price: building.price,
                classSize: building.school_class_size,
                minimumStudentQualification: building.school_min_student_qa,
                cycleActive: building.school_cycle_active,
                classCount: building.desired_workers,
              }]
            : [],
        );
        if (schoolBuildings.length === 0) return;
        const schoolResidences = homes.flatMap((home) => {
          const building = workplaceById.get(home.id);
          if (!building || getResidenceDefinition(building.building_type)?.kind !== 'residence') {
            return [];
          }
          return [{
            id: building.id,
            cityId: building.city_id,
            ownerId: building.created_by,
            type: building.building_type,
            x: building.tile_x,
            y: building.tile_y,
            averageIncome: home.averageIncome,
          }];
        });
        const schoolResult = await runSchoolSystem(client, {
          day: state.day,
          schools: schoolBuildings,
          residences: schoolResidences,
          demandByProduct: demandBasicByProduct,
          averagePrices,
          shops,
          history: monthlySales,
          subsidizedChildrenBooksCityIds: new Set(
            [...municipalLawsByCityId]
              .filter(([, laws]) => laws.subsidizedChildrenBooks)
              .map(([cityId]) => cityId),
          ),
        });
        await applyWalletBatch(client, schoolResult.revenueByOwner, 'credit');
        if (schoolResult.changed) changed = true;
      });
      });
      await runStage('produção', async () => {
      // Construções produtivas: demanda de Ferramentas, penalidade de eficiência e produção diária.
      const productiveSites = workplaces.filter((site) => {
        const definition = getResidenceDefinition(site.building_type);
        return Boolean(site.active && definition?.production && site.status === 'completed');
      });
      const { rows: productionStates } = productiveSites.length > 0
        ? await client.query<{
            id: string;
            stock: number;
          stock_levels: StockLevels;
          tool_stock: number;
            wood_stock: number;
            iron_stock: number;
            charcoal_stock: number;
            sugarcane_stock: number;
            selected_input_product_id: string | null;
            selected_stock_product_id: string | null;
            efficiency_penalty: number;
            production_progress: number;
          }>(
            `SELECT id, stock, stock_levels, tool_stock, wood_stock, iron_stock, charcoal_stock, sugarcane_stock,
                    selected_input_product_id, selected_stock_product_id,
                    efficiency_penalty, production_progress
             FROM all_buildings
             WHERE id = ANY($1::uuid[])`,
            [productiveSites.map((site) => site.id)],
          )
        : { rows: [] };
      const productionStateById = new Map(productionStates.map((row) => [row.id, row]));
      const { rows: productionInputStocks } = productiveSites.length > 0
        ? await client.query<{ building_id: string; product_id: string; quantity: number }>(
            `SELECT stock.building_id, stock.product_id,
                      GREATEST(stock.quantity - COALESCE(reserved.quantity, 0), 0)::int AS quantity
               FROM building_input_stock stock
               LEFT JOIN LATERAL (
                 SELECT COALESCE(SUM(reservation.quantity), 0)::int AS quantity
                 FROM export_import_offer_reservations reservation
                 JOIN export_import_offers offer
                   ON offer.id = reservation.offer_id
                  AND offer.status = 'open' AND offer.remaining_quantity > 0
                 WHERE reservation.source_building_id = stock.building_id
                   AND offer.product_id = stock.product_id
               ) reserved ON TRUE
               WHERE stock.building_id = ANY($1::uuid[])`,
            [productiveSites.map((site) => site.id)],
          )
        : { rows: [] };
      const inputStocksByBuilding = new Map<string, Map<string, number>>();
      for (const stock of productionInputStocks) {
        const stocks = inputStocksByBuilding.get(stock.building_id) ?? new Map<string, number>();
        stocks.set(stock.product_id, stock.quantity);
        inputStocksByBuilding.set(stock.building_id, stocks);
      }
      const productionUpdates: {
        id: string;
        units: number;
        progress: number;
        toolDemand: number;
        woodUsed: number;
        ironUsed: number;
        charcoalUsed: number;
        sugarcaneUsed: number;
        inputStocksUsed: Record<string, number>;
        penalty: number;
      }[] = [];
      const productionHistory: ProductionHistoryEntry[] = [];
      const residenceProductionIncomeUpdates: { id: string; income: number }[] = [];
      for (const site of productiveSites) {
        const definition = getResidenceDefinition(site.building_type);
        if (!definition?.production) continue;
        const count = definition.fixedResidentWorkers
          ? site.occupants
          : workers.get(site.id) ?? 0;
        const current = productionStateById.get(site.id);
        if (!current) continue;
        const productionRule = getProductionRuleForBuilding(
          site.building_type,
          current.selected_stock_product_id,
        );
        if (!productionRule) continue;
        const usesTools =
          Boolean(definition.toolCapacity) && productionRule.batchInputs?.tools === undefined;
        const demand = usesTools ? rollToolDemand(count, Math.random, definition.toolDemandPerWorker) : 0;
        const demandMet = current.tool_stock >= demand;
        const penalty = usesTools
          ? nextEfficiencyPenalty(current.efficiency_penalty, demandMet)
          : current.efficiency_penalty;
        const generatedPoints =
          count *
          getDailyWorkPoints(
            site.work_hours_per_day,
            RESIDENCE_STATS.health,
            averageTechniques.get(site.id) ?? 10,
          );
        const month = Number(state.day.slice(5, 7));
        const seasonalEfficiency =
          site.building_type === 'farm_dairy' ? getDairyFarmEfficiency(month) : 1;
        const batchProductId = definition.selectableInputProductIds
          ? current.selected_input_product_id
          : productionRule.batchStockProductId;
        const batchStock = batchProductId === 'sugarcane'
          ? current.sugarcane_stock
          : inputStocksByBuilding.get(site.id)?.get(batchProductId ?? '') ?? 0;
        const inputStocks = Object.fromEntries(inputStocksByBuilding.get(site.id) ?? []);
        for (const productId of Object.keys(definition.inputCapacities ?? {})) {
          inputStocks[productId] ??= 0;
        }
        const result = planProduction(productionRule, {
          progress: current.production_progress,
          workPoints: generatedPoints * seasonalEfficiency,
          penalty,
          freeSpace:
            getStockCapacity(
              definition,
              'stock',
              current.stock_levels,
              current.selected_stock_product_id,
            ) - current.stock,
          wood: current.wood_stock,
          iron: current.iron_stock,
          charcoal: current.charcoal_stock,
          batchStock,
          tools: current.tool_stock,
          inputStocks,
        });
        const usesGenericInput = Boolean(batchProductId && definition.inputCapacities?.[batchProductId]);
        const inputStocksUsed = { ...result.inputStocksUsed };
        if (usesGenericInput && result.batchStockUsed > 0) {
          inputStocksUsed[batchProductId!] =
            (inputStocksUsed[batchProductId!] ?? 0) + result.batchStockUsed;
        }
        const stockUsage = routeProductionStockUsage(
          definition,
          { ...result, inputStocksUsed },
        );
        productionUpdates.push({
          id: site.id,
          units: result.units,
          progress: result.progress,
          toolDemand: usesTools && demandMet ? demand + result.toolsUsed : result.toolsUsed,
          woodUsed: stockUsage.woodUsed,
          ironUsed: stockUsage.ironUsed,
          charcoalUsed: stockUsage.charcoalUsed,
          sugarcaneUsed: batchProductId === 'sugarcane' ? result.batchStockUsed : 0,
          inputStocksUsed: stockUsage.inputStocksUsed,
          penalty,
        });
        productionHistory.push({
          buildingId: site.id,
          productId: getSelectedOutputProductId(
            site.building_type,
            current.selected_stock_product_id,
          ) ?? undefined,
          workPoints: generatedPoints * seasonalEfficiency,
          produced: result.units,
          efficiency: (100 - penalty) * seasonalEfficiency,
          ...(definition.selectableOutputProducts
            ? { workPointsPerUnit: productionRule.workPointsPerUnit }
            : {}),
        });
        if (isFixedProductionResidence(site.building_type)) {
          const outputProductId = getSelectedOutputProductId(
            site.building_type,
            current.selected_stock_product_id,
          );
          if (!outputProductId) {
            throw new Error(`A residência produtiva ${site.id} não tem um produto configurado.`);
          }
          const isChacara = site.building_type === 'chacara';
          let productionPrice: number | null;
          let cityAverageIncome: number | null;
          if (isChacara) {
            productionPrice =
              marketAveragePrices.get(getCityProductKey(site.city_id, outputProductId)) ?? null;
            cityAverageIncome = averageCityIncomeByCityId.get(site.city_id) ?? null;
          } else {
            const averageCitySalary = averageCitySalaryByCityId.get(site.city_id);
            if (averageCitySalary === undefined) {
              throw new Error(`O salário médio da cidade ${site.city_id} não foi calculado.`);
            }
            productionPrice = getRuralResidenceProductionUnitPrice(
              outputProductId,
              lowestWarehousePurchasePrices.get(
                getCityProductKey(site.city_id, outputProductId),
              ) ?? null,
              averageCitySalary,
            );
            cityAverageIncome = null;
          }
          residenceProductionIncomeUpdates.push({
            id: site.id,
            income: getResidenceProductionDailyPerCapitaIncome(
              getTheoreticalResidenceProductionUnits(
                site.building_type,
                current.selected_stock_product_id,
                generatedPoints,
              ),
              productionPrice,
              cityAverageIncome,
              site.occupants,
            ),
          });
        }
      }
      if (productionUpdates.length > 0) {
        await client.query(
          `UPDATE all_buildings building
           SET stock = building.stock + production.units,
               production_progress = production.progress,
               tool_stock = building.tool_stock - production.tool_demand,
               wood_stock = building.wood_stock - production.wood_used,
               iron_stock = building.iron_stock - production.iron_used,
               charcoal_stock = building.charcoal_stock - production.charcoal_used,
               sugarcane_stock = building.sugarcane_stock - production.sugarcane_used,
               efficiency_penalty = production.penalty
           FROM UNNEST(
             $1::uuid[], $2::integer[], $3::double precision[], $4::integer[],
             $5::integer[], $6::integer[], $7::integer[], $8::integer[], $9::double precision[]
           ) AS production(
             id, units, progress, tool_demand, wood_used, iron_used, charcoal_used, sugarcane_used, penalty
           )
           WHERE building.id = production.id`,
          [
            productionUpdates.map((update) => update.id),
            productionUpdates.map((update) => update.units),
            productionUpdates.map((update) => update.progress),
            productionUpdates.map((update) => update.toolDemand),
            productionUpdates.map((update) => update.woodUsed),
            productionUpdates.map((update) => update.ironUsed),
            productionUpdates.map((update) => update.charcoalUsed),
            productionUpdates.map((update) => update.sugarcaneUsed),
            productionUpdates.map((update) => update.penalty),
          ],
        );
        const inputConsumptions = productionUpdates.filter(
          (update) => Object.values(update.inputStocksUsed).some((quantity) => quantity > 0),
        ).flatMap((update) =>
          Object.entries(update.inputStocksUsed)
            .filter(([, quantity]) => quantity > 0)
            .map(([productId, quantity]) => ({ id: update.id, productId, quantity })),
        );
        const productionInputsToLog = new Map<string, number>();
        const addProductionInput = (buildingId: string, productId: string, quantity: number) => {
          if (quantity <= 0) return;
          const key = `${buildingId}\u0000${productId}`;
          productionInputsToLog.set(key, (productionInputsToLog.get(key) ?? 0) + quantity);
        };
        for (const update of productionUpdates) {
          addProductionInput(update.id, 'tools', update.toolDemand);
          addProductionInput(update.id, 'wood', update.woodUsed);
          addProductionInput(update.id, 'iron', update.ironUsed);
          addProductionInput(update.id, 'charcoal', update.charcoalUsed);
          addProductionInput(update.id, 'sugarcane', update.sugarcaneUsed);
          for (const [productId, quantity] of Object.entries(update.inputStocksUsed)) {
            addProductionInput(update.id, productId, quantity);
          }
        }
        if (productionInputsToLog.size > 0) {
          const entries = [...productionInputsToLog].map(([key, quantity]) => {
            const [buildingId, productId] = key.split('\u0000');
            return { buildingId, productId, quantity };
          });
          await client.query(
            `INSERT INTO production_input_history (building_id, product_id, day, quantity)
             SELECT batch.building_id, batch.product_id, $1::date, batch.quantity
             FROM UNNEST($2::uuid[], $3::text[], $4::double precision[])
               AS batch(building_id, product_id, quantity)
             ON CONFLICT (building_id, product_id, day) DO UPDATE
             SET quantity = production_input_history.quantity + EXCLUDED.quantity`,
            [
              state.day,
              entries.map((entry) => entry.buildingId),
              entries.map((entry) => entry.productId),
              entries.map((entry) => entry.quantity),
            ],
          );
        }
        if (inputConsumptions.length > 0) {
          const { rowCount } = await client.query(
            `UPDATE building_input_stock stock
             SET quantity = stock.quantity - consumption.quantity
             FROM UNNEST($1::uuid[], $2::text[], $3::integer[])
               AS consumption(building_id, product_id, quantity)
             WHERE stock.building_id = consumption.building_id
               AND stock.product_id = consumption.product_id
               AND stock.quantity >= consumption.quantity`,
            [
              inputConsumptions.map((update) => update.id),
              inputConsumptions.map((update) => update.productId),
              inputConsumptions.map((update) => update.quantity),
            ],
          );
          if (rowCount !== inputConsumptions.length) {
            throw new Error('O estoque de insumos mudou durante a produção diária.');
          }
        }
        changed = true;
      }
      if (residenceProductionIncomeUpdates.length > 0) {
        await client.query(
          `UPDATE all_buildings AS building
           SET residence_production_daily_income = updates.income
           FROM UNNEST($1::uuid[], $2::numeric[]) AS updates(id, income)
           WHERE building.id = updates.id`,
          [
            residenceProductionIncomeUpdates.map((update) => update.id),
            residenceProductionIncomeUpdates.map((update) => update.income),
          ],
        );
        changed = true;
      }
      await logProductionBatch(client, state.day, productionHistory);
      });
      await runStage('fazendas', async () => {
      // Crescimento e colheita/corte das fazendas agrícolas.
      const { rows: farmRows } = await client.query<{
        id: string;
        building_type: FarmCropType;
        work_hours_per_day: number;
        stock: number;
        stock_levels: StockLevels;
        crop_phase: Crop['phase'];
        crop_planted_day: string;
        crop_ratio_sum: number;
        crop_days: number;
        crop_yield: number;
        crop_harvested: number;
      }>(
        `SELECT id, building_type, work_hours_per_day, stock, stock_levels, crop_phase,
                to_char(crop_planted_day, 'YYYY-MM-DD') AS crop_planted_day,
                crop_ratio_sum, crop_days, crop_yield, crop_harvested
         FROM all_buildings
         WHERE building_type = ANY($1::text[]) AND status = 'completed'
           AND active = TRUE AND crop_phase IS NOT NULL`,
        [FARM_CROP_TYPES],
      );
      const farmUpdates: {
        id: string;
        stockDelta: number;
        phase: Crop['phase'] | null;
        plantedDay: string | null;
        ratioSum: number;
        days: number;
        yieldUnits: number;
        harvested: number;
      }[] = [];
      const farmHistory: ProductionHistoryEntry[] = [];
      for (const farm of farmRows) {
        const cropRule = RESIDENCES[farm.building_type].cropRule;
        if (!cropRule) {
          throw new Error(`A fazenda ${farm.id} não tem regras de cultivo configuradas.`);
        }
        const farmPoints =
          (workers.get(farm.id) ?? 0) *
          getDailyWorkPoints(
            farm.work_hours_per_day,
            RESIDENCE_STATS.health,
            averageTechniques.get(farm.id) ?? 10,
          );
        const crop: Crop = {
          phase: farm.crop_phase,
          plantedDay: farm.crop_planted_day,
          ratioSum: farm.crop_ratio_sum,
          days: farm.crop_days,
          yieldUnits: farm.crop_yield,
          harvested: farm.crop_harvested,
        };
        let farmProduced = 0;
        let farmWorkPointsPerUnit: number | null = null;
        if (crop.phase === 'growing') {
          const next = advanceGrowth(crop, state.day, farmPoints, cropRule);
          farmUpdates.push({
            id: farm.id,
            stockDelta: 0,
            phase: next.phase,
            plantedDay: next.plantedDay,
            ratioSum: next.ratioSum,
            days: next.days,
            yieldUnits: next.yieldUnits,
            harvested: next.harvested,
          });
        } else {
          const capacity = getStockCapacity(
            RESIDENCES[farm.building_type],
            'stock',
            farm.stock_levels,
          );
          const { units, done } = planHarvest(
            crop,
            farmPoints,
            Math.max(0, capacity - farm.stock),
            cropRule,
          );
          farmProduced = units;
          if (farmProduced > 0) {
            farmWorkPointsPerUnit = getObservedFarmWorkPointsPerUnit(crop, cropRule);
          }
          farmUpdates.push({
            id: farm.id,
            stockDelta: units,
            phase: done ? null : crop.phase,
            plantedDay: done ? null : crop.plantedDay,
            ratioSum: done ? 0 : crop.ratioSum,
            days: done ? 0 : crop.days,
            yieldUnits: done ? 0 : crop.yieldUnits,
            harvested: done ? 0 : crop.harvested + units,
          });
        }
        farmHistory.push({
          buildingId: farm.id,
          productId: RESIDENCES[farm.building_type].stockProductId,
          workPoints: farmPoints,
          produced: farmProduced,
          efficiency: getDailyWorkRatio(farmPoints, cropRule.dailyWorkPoints) * 100,
          ...(farmWorkPointsPerUnit !== null
            ? { workPointsPerUnit: farmWorkPointsPerUnit }
            : {}),
        });
        changed = true;
      }
      if (farmUpdates.length > 0) {
        await client.query(
          `UPDATE all_buildings building
           SET stock = building.stock + farm.stock_delta,
               crop_phase = farm.phase,
               crop_planted_day = farm.planted_day,
               crop_ratio_sum = farm.ratio_sum,
               crop_days = farm.days,
               crop_yield = farm.yield_units,
               crop_harvested = farm.harvested
           FROM UNNEST(
             $1::uuid[], $2::integer[], $3::text[], $4::date[],
             $5::double precision[], $6::integer[], $7::integer[], $8::integer[]
           ) AS farm(
             id, stock_delta, phase, planted_day, ratio_sum, days, yield_units, harvested
           )
           WHERE building.id = farm.id`,
          [
            farmUpdates.map((update) => update.id),
            farmUpdates.map((update) => update.stockDelta),
            farmUpdates.map((update) => update.phase),
            farmUpdates.map((update) => update.plantedDay),
            farmUpdates.map((update) => update.ratioSum),
            farmUpdates.map((update) => update.days),
            farmUpdates.map((update) => update.yieldUnits),
            farmUpdates.map((update) => update.harvested),
          ],
        );
      }
      await logProductionBatch(client, state.day, farmHistory);
      });
      await runStage('transporte', async () => {
      // Executa todos os vínculos antes das automações de coleta e fornecimento.
      const { rows: allWarehouseRows } = await client.query<{
        id: string;
        tile_x: number;
        tile_y: number;
        building_type: ResidenceType;
        created_by: string;
        active: boolean;
        collector_active: boolean;
        supplier_active: boolean;
        equalization_active: boolean;
      }>(
        `SELECT building.id, building.tile_x, building.tile_y, building.building_type,
                building.created_by,
                building.active,
                COALESCE(automation.collector_active, FALSE) AS collector_active,
                COALESCE(automation.supplier_active, FALSE) AS supplier_active,
                COALESCE(automation.equalization_active, FALSE) AS equalization_active
         FROM all_buildings building
         LEFT JOIN warehouse_automation_settings automation ON automation.building_id = building.id
         WHERE building.building_type IN ('warehouse', 'silo') AND building.status = 'completed'
         ORDER BY building.tile_x, building.tile_y, building.id`,
      );
      const warehouseRows = allWarehouseRows.filter((warehouse) => warehouse.active);
      const { rows: galpaoRows } = await client.query<{
        id: string;
        warehouse_id: string;
        created_by: string;
        tile_x: number;
        tile_y: number;
        galpao_collect_active: boolean;
        galpao_equalization_active: boolean;
      }>(
        `SELECT galpao.id, link.warehouse_id, galpao.created_by,
                galpao.tile_x, galpao.tile_y, galpao.galpao_collect_active,
                galpao.galpao_equalization_active
         FROM all_buildings galpao
         JOIN building_warehouse_links link ON link.building_id = galpao.id
         JOIN all_buildings warehouse ON warehouse.id = link.warehouse_id
         WHERE galpao.building_type = 'galpao'
           AND galpao.status = 'completed'
           AND warehouse.building_type = 'warehouse'
           AND warehouse.status = 'completed'
           AND galpao.active = TRUE
           AND warehouse.active = TRUE
           AND warehouse.created_by = galpao.created_by
         ORDER BY galpao.id`,
      );
      const { rows: equalizationGalpaoRows } = await client.query<{
        id: string;
        warehouse_id: string | null;
        created_by: string;
        tile_x: number;
        tile_y: number;
        active: boolean;
        galpao_equalization_active: boolean;
        warehouse_active: boolean | null;
      }>(
        `SELECT galpao.id, link.warehouse_id, galpao.created_by,
                galpao.tile_x, galpao.tile_y, galpao.active,
                galpao.galpao_equalization_active, warehouse.active AS warehouse_active
         FROM all_buildings galpao
         LEFT JOIN building_warehouse_links link ON link.building_id = galpao.id
         LEFT JOIN all_buildings warehouse
           ON warehouse.id = link.warehouse_id
          AND warehouse.building_type = 'warehouse'
          AND warehouse.status = 'completed'
          AND warehouse.created_by = galpao.created_by
         WHERE galpao.building_type = 'galpao'
           AND galpao.status = 'completed'
         ORDER BY galpao.id`,
      );
      const { rows: galpaoInventoryRows } = equalizationGalpaoRows.length > 0
        ? await client.query<{
            building_id: string;
            product_id: string;
            quantity: number;
          }>(
            `SELECT stock.building_id, stock.product_id,
                    GREATEST(stock.quantity - COALESCE(reserved.quantity, 0), 0)::int AS quantity
             FROM building_input_stock stock
             LEFT JOIN LATERAL (
               SELECT COALESCE(SUM(reservation.quantity), 0)::int AS quantity
               FROM export_import_offer_reservations reservation
               JOIN export_import_offers offer
                 ON offer.id = reservation.offer_id
                AND offer.status = 'open' AND offer.remaining_quantity > 0
               WHERE reservation.source_building_id = stock.building_id
                 AND offer.product_id = stock.product_id
             ) reserved ON TRUE
             WHERE stock.building_id = ANY($1::uuid[])`,
            [equalizationGalpaoRows.map((galpao) => galpao.id)],
          )
        : { rows: [] as { building_id: string; product_id: string; quantity: number }[] };
      const galpaoInventoryById = new Map<string, Map<string, number>>();
      for (const galpao of equalizationGalpaoRows) {
        galpaoInventoryById.set(galpao.id, new Map());
      }
      for (const stock of galpaoInventoryRows) {
        galpaoInventoryById.get(stock.building_id)?.set(stock.product_id, stock.quantity);
      }
      const activeGalpaoRows = galpaoRows.filter((galpao) => galpao.galpao_collect_active);
      const workplaceById = new Map(workplaces.map((workplace) => [workplace.id, workplace]));
      const warehouseById = new Map(allWarehouseRows.map((warehouse) => [warehouse.id, warehouse]));
      type LinkedBuildingRow = {
        id: string;
        warehouse_id: string;
        building_type: ResidenceType;
        stock: number;
        stock_levels: StockLevels;
        tool_stock: number;
        wood_stock: number;
        iron_stock: number;
        charcoal_stock: number;
        sugarcane_stock: number;
        selected_input_product_id: string | null;
        selected_stock_product_id: string | null;
        input_stocks: Record<string, number>;
        galpao_collect_active: boolean;
      };
      type WarehouseInventoryRow = {
        warehouse_id: string;
        product_id: string;
        quantity: number;
        minimum_stock: number;
        maximum_stock: number | null;
        has_stock_row: boolean;
      };
      const warehouseIds = allWarehouseRows.map((warehouse) => warehouse.id);
      const activeWarehouseIds = [...new Set([
        ...warehouseRows
          .filter((warehouse) =>
            warehouse.collector_active ||
            (supportsWarehouseSupplier(warehouse.building_type) && warehouse.supplier_active),
          )
          .map((warehouse) => warehouse.id),
        ...galpaoRows.map((galpao) => galpao.warehouse_id),
      ])];
      const activeTransportBuildingTypes = Object.entries(RESIDENCES)
        .filter(([type, definition]) =>
          definition.kind === 'shop' || supportsProductionHistory(type),
        )
        .map(([type]) => type);
      type ActiveBuildingRow = {
        id: string;
        created_by: string;
        tile_x: number;
        tile_y: number;
        building_type: ResidenceType;
        stock: number;
        stock_levels: StockLevels;
        tool_stock: number;
        wood_stock: number;
        iron_stock: number;
        charcoal_stock: number;
        sugarcane_stock: number;
        selected_input_product_id: string | null;
        selected_stock_product_id: string | null;
        galpao_collect_active: boolean;
      };
      const { rows: activeBuildingRows } = activeWarehouseIds.length > 0
        ? await client.query<ActiveBuildingRow>(
            `SELECT building.id, building.created_by, building.tile_x, building.tile_y,
                    building.building_type, building.stock, building.stock_levels,
                    building.tool_stock, building.wood_stock, building.iron_stock,
                    building.charcoal_stock, building.sugarcane_stock,
                    building.selected_input_product_id, building.selected_stock_product_id,
                    building.galpao_collect_active
             FROM all_buildings building
             WHERE building.status = 'completed'
               AND building.active = TRUE
               AND building.building_type = ANY($2::text[])
               AND EXISTS (
                 SELECT 1 FROM all_buildings storage
                 WHERE storage.id = ANY($1::uuid[])
                   AND storage.created_by = building.created_by
                   AND ABS(storage.tile_x - building.tile_x) <= $3
                   AND ABS(storage.tile_y - building.tile_y) <= $3
               )
             ORDER BY building.id`,
            [activeWarehouseIds, activeTransportBuildingTypes, LINK_RADIUS * 2 + 5],
          )
        : { rows: [] as ActiveBuildingRow[] };
      const activeBuildingById = new Map(activeBuildingRows.map((building) => [building.id, building]));
      const { rows: linked } = warehouseIds.length > 0
        ? await client.query<LinkedBuildingRow>(
            `SELECT building.id, link.warehouse_id, building.building_type, building.stock,
                    building.stock_levels,
                    building.tool_stock, building.wood_stock, building.iron_stock,
                    building.charcoal_stock, building.sugarcane_stock,
                    building.selected_input_product_id, building.selected_stock_product_id,
                    building.galpao_collect_active
             FROM all_buildings building
             JOIN building_warehouse_links link ON link.building_id = building.id
             WHERE link.warehouse_id = ANY($1::uuid[]) AND building.status = 'completed'
               AND building.active = TRUE
             ORDER BY link.warehouse_id, building.id`,
            [warehouseIds],
          )
        : { rows: [] as LinkedBuildingRow[] };
      const linkedIds = linked.map((building) => building.id);
      const { rows: linkedInputStocks } = linkedIds.length > 0
        ? await client.query<{ building_id: string; product_id: string; quantity: number }>(
            `SELECT stock.building_id, stock.product_id,
                    GREATEST(stock.quantity - COALESCE(reserved.quantity, 0), 0)::int AS quantity
             FROM building_input_stock stock
             LEFT JOIN LATERAL (
               SELECT COALESCE(SUM(reservation.quantity), 0)::int AS quantity
               FROM export_import_offer_reservations reservation
               JOIN export_import_offers offer
                 ON offer.id = reservation.offer_id
                AND offer.status = 'open' AND offer.remaining_quantity > 0
               WHERE reservation.source_building_id = stock.building_id
                 AND offer.product_id = stock.product_id
             ) reserved ON TRUE
             WHERE stock.building_id = ANY($1::uuid[])`,
            [linkedIds],
          )
        : { rows: [] as { building_id: string; product_id: string; quantity: number }[] };
      const { rows: inventoryRows } = warehouseIds.length > 0
        ? await client.query<WarehouseInventoryRow>(
            `SELECT COALESCE(stock.building_id, settings.building_id) AS warehouse_id,
                    COALESCE(stock.product_id, settings.product_id) AS product_id,
                    GREATEST(COALESCE(stock.quantity, 0) - COALESCE(reserved.quantity, 0), 0)::int AS quantity,
                    COALESCE(settings.minimum_stock, 0) AS minimum_stock,
                    settings.maximum_stock,
                    stock.building_id IS NOT NULL AS has_stock_row
             FROM warehouse_stock stock
             FULL OUTER JOIN warehouse_product_settings settings
               ON settings.building_id = stock.building_id
              AND settings.product_id = stock.product_id
             LEFT JOIN LATERAL (
               SELECT COALESCE(SUM(reservation.quantity), 0)::int AS quantity
               FROM export_import_offer_reservations reservation
               JOIN export_import_offers offer
                 ON offer.id = reservation.offer_id
                AND offer.status = 'open' AND offer.remaining_quantity > 0
               WHERE reservation.source_building_id = COALESCE(stock.building_id, settings.building_id)
                 AND offer.product_id = COALESCE(stock.product_id, settings.product_id)
             ) reserved ON TRUE
             WHERE COALESCE(stock.building_id, settings.building_id) = ANY($1::uuid[])`,
            [warehouseIds],
          )
        : { rows: [] as WarehouseInventoryRow[] };

      const linkedByWarehouse = new Map<string, LinkedBuildingRow[]>();
      const linkedById = new Map(linked.map((building) => [building.id, building]));
      type LinkedBuildingState = LinkedBuildingRow & {
        buildingId: string;
        type: ResidenceType;
        toolStock: number;
        woodStock: number;
        ironStock: number;
        charcoalStock: number;
        sugarcaneStock: number;
        inputStocks: Record<string, number>;
        selectedInputProductId: string | null;
        selectedOutputProductId: string | null;
        stockLevels: StockLevels;
      };
      const linkedStateById = new Map<string, LinkedBuildingState>();
      for (const building of linked) {
        if (!linkedStateById.has(building.id)) {
          linkedStateById.set(building.id, {
            ...building,
            buildingId: building.id,
            type: building.building_type,
            toolStock: building.tool_stock,
            woodStock: building.wood_stock,
            ironStock: building.iron_stock,
            charcoalStock: building.charcoal_stock,
            sugarcaneStock: building.sugarcane_stock,
            inputStocks: {},
            selectedInputProductId: building.selected_input_product_id,
            selectedOutputProductId: building.selected_stock_product_id,
            stockLevels: building.stock_levels,
            input_stocks: {},
          });
        }
      }
      for (const building of activeBuildingRows) {
        if (linkedStateById.has(building.id)) continue;
        linkedStateById.set(building.id, {
          ...building,
          warehouse_id: '',
          buildingId: building.id,
          type: building.building_type,
          galpao_collect_active: building.galpao_collect_active,
          toolStock: building.tool_stock,
          woodStock: building.wood_stock,
          ironStock: building.iron_stock,
          charcoalStock: building.charcoal_stock,
          sugarcaneStock: building.sugarcane_stock,
          inputStocks: {},
          selectedInputProductId: building.selected_input_product_id,
          selectedOutputProductId: building.selected_stock_product_id,
          stockLevels: building.stock_levels,
          input_stocks: {},
        });
      }
      for (const building of linked) {
        const buildings = linkedByWarehouse.get(building.warehouse_id) ?? [];
        buildings.push(building);
        linkedByWarehouse.set(building.warehouse_id, buildings);
      }
      const inputStocksByBuilding = new Map<string, Record<string, number>>();
      const activeCandidateIds = activeBuildingRows
        .map((building) => building.id)
        .filter((buildingId) => !linkedById.has(buildingId));
      const { rows: activeInputStocks } = activeCandidateIds.length > 0
        ? await client.query<{ building_id: string; product_id: string; quantity: number }>(
            `SELECT building_id, product_id, quantity
             FROM building_input_stock
             WHERE building_id = ANY($1::uuid[])`,
            [activeCandidateIds],
          )
        : { rows: [] as { building_id: string; product_id: string; quantity: number }[] };
      for (const stock of [...linkedInputStocks, ...activeInputStocks]) {
        const buildingStocks = inputStocksByBuilding.get(stock.building_id) ?? {};
        buildingStocks[stock.product_id] = stock.quantity;
        inputStocksByBuilding.set(stock.building_id, buildingStocks);
      }
      for (const [buildingId, stocks] of inputStocksByBuilding) {
        const linkedState = linkedStateById.get(buildingId);
        if (linkedState) {
          linkedState.input_stocks = stocks;
          linkedState.inputStocks = stocks;
        }
      }
      const inventoryByWarehouse = new Map<string, {
        stock: Map<string, number>;
        minimumStock: Map<string, number>;
        maximumStock: Map<string, number | null>;
        existingStockProducts: Set<string>;
      }>();
      for (const warehouse of allWarehouseRows) {
        inventoryByWarehouse.set(warehouse.id, {
          stock: new Map(),
          minimumStock: new Map(),
          maximumStock: new Map(),
          existingStockProducts: new Set(),
        });
      }
      for (const row of inventoryRows) {
        const inventory = inventoryByWarehouse.get(row.warehouse_id);
        if (!inventory) continue;
        inventory.stock.set(row.product_id, row.quantity);
        inventory.minimumStock.set(row.product_id, row.minimum_stock);
        inventory.maximumStock.set(row.product_id, row.maximum_stock);
        if (row.has_stock_row) inventory.existingStockProducts.add(row.product_id);
      }

      const transportLogRows: {
        warehouseId: string;
        buildingId: string;
        buildingType: string;
        productId: string;
        direction: 'in' | 'out';
        wanted: number;
        moved: number;
        workPoints: number;
        phase: string;
        sourceId: string | null;
        sourceType: string | null;
        destinationId: string | null;
        destinationType: string | null;
        sourceStockBefore: number | null;
        sourceStockAfter: number | null;
        destinationStockBefore: number | null;
        destinationStockAfter: number | null;
        reason: string | null;
        errorDetail: string | null;
      }[] = [];
      const transportDemandByWarehouse = new Map<string, number>();
      const warehouseStockDeltas = new Map<string, Map<string, number>>();
      const buildingChanges = new Map<string, {
        stock: number;
        tools: number;
        wood: number;
        iron: number;
        charcoal: number;
        sugarcane: number;
        inputStocks: Map<string, number>;
      }>();
      const transportedByBuilding = new Map<string, number>();
      const productionByBuilding = new Map<string, ProductionHistoryEntry>();
      const workPointsByWarehouse = new Map<string, number>();
      for (const warehouse of warehouseRows) {
        const warehouseSite = workplaceById.get(warehouse.id);
        const workPoints =
          (workers.get(warehouse.id) ?? 0) *
          getDailyWorkPoints(
            warehouseSite?.work_hours_per_day ?? 8,
            RESIDENCE_STATS.health,
            averageTechniques.get(warehouse.id) ?? 10,
          );
        workPointsByWarehouse.set(warehouse.id, workPoints);
        productionByBuilding.set(warehouse.id, {
          buildingId: warehouse.id,
          workPoints,
        });
      }

      const recordTransportPlan = (
        warehouseId: string,
        plan: ReturnType<typeof planTransfersDetailed>,
        workingStock?: Map<string, number>,
        sourceExtensionId?: string,
      ) => {
        const warehouse = warehouseById.get(warehouseId);
        const inventory = inventoryByWarehouse.get(warehouseId);
        if (!warehouse || !inventory) {
          throw new Error(`Não foi possível registrar o transporte do armazém ${warehouseId}.`);
        }
        const warehouseBalances = new Map(workingStock ?? inventory.stock);
        if (!workingStock) {
          for (const [productId, delta] of warehouseStockDeltas.get(warehouseId) ?? []) {
            warehouseBalances.set(
              productId,
              (warehouseBalances.get(productId) ?? 0) + delta,
            );
          }
        }
        const buildingBalances = new Map<string, number>();
        const getBuildingType = (buildingId: string) =>
          linkedStateById.get(buildingId)?.building_type ??
          activeBuildingById.get(buildingId)?.building_type ??
          warehouseById.get(buildingId)?.building_type ??
          null;
        const getBalance = (buildingId: string, productId: string): number | null => {
          const key = `${buildingId}:${productId}`;
          if (buildingBalances.has(key)) return buildingBalances.get(key) ?? 0;
          if (buildingId === warehouseId) {
            return warehouseBalances.get(productId) ?? 0;
          }
          const building = linkedStateById.get(buildingId);
          if (!building) return null;
          const balance = getLogisticsLinkProductStock(toLogisticsLink(building), productId);
          buildingBalances.set(key, balance);
          return balance;
        };
        for (const attempt of plan.attempts) {
          const { sourceId, destinationId } = getTransferEndpoints(
            warehouseId,
            attempt.buildingId,
            attempt.direction,
            sourceExtensionId,
          );
          const sourceType = getBuildingType(sourceId);
          const destinationType = getBuildingType(destinationId);
          const sourceStockBefore = getBalance(sourceId, attempt.productId);
          const destinationStockBefore = getBalance(destinationId, attempt.productId);
          const sourceStockAfter =
            sourceStockBefore === null ? null : sourceStockBefore - attempt.moved;
          const destinationStockAfter =
            destinationStockBefore === null
              ? null
              : destinationStockBefore + attempt.moved;
          if (sourceStockAfter !== null) {
            buildingBalances.set(`${sourceId}:${attempt.productId}`, sourceStockAfter);
            if (sourceId === warehouseId) {
              warehouseBalances.set(attempt.productId, sourceStockAfter);
            }
          }
          if (destinationStockAfter !== null) {
            buildingBalances.set(`${destinationId}:${attempt.productId}`, destinationStockAfter);
            if (destinationId === warehouseId) {
              warehouseBalances.set(attempt.productId, destinationStockAfter);
            }
          }
          const phase = sourceExtensionId
            ? 'galpao_to_production'
            : destinationType === 'galpao'
              ? 'warehouse_to_galpao'
              : attempt.direction === 'out'
                ? 'production_to_warehouse'
                : 'warehouse_to_linked_building';
          transportLogRows.push({
            warehouseId,
            buildingId: attempt.buildingId,
            buildingType: getBuildingType(attempt.buildingId) ?? '',
            productId: attempt.productId,
            direction: attempt.direction,
            wanted: attempt.wanted,
            moved: attempt.moved,
            workPoints: getTransportDemand(attempt.productId, attempt.moved),
            phase,
            sourceId,
            sourceType,
            destinationId,
            destinationType,
            sourceStockBefore,
            sourceStockAfter,
            destinationStockBefore,
            destinationStockAfter,
            reason: attempt.reason,
            errorDetail: null,
          });
        }
        const stockDeltas = warehouseStockDeltas.get(warehouseId) ?? new Map<string, number>();
        for (const transfer of plan.transfers) {
          if (sourceExtensionId) {
            if (transfer.direction !== 'in') {
              throw new Error('O abastecimento do Galpão gerou uma transferência inválida.');
            }
            const extension = linkedStateById.get(sourceExtensionId);
            if (!extension || !isWarehouseExtension(extension.building_type)) {
              throw new Error(`A extensão ${sourceExtensionId} não foi carregada.`);
            }
            const extensionChanges = buildingChanges.get(sourceExtensionId) ?? {
              stock: 0,
              tools: 0,
              wood: 0,
              iron: 0,
              charcoal: 0,
              sugarcane: 0,
              inputStocks: new Map<string, number>(),
            };
            extensionChanges.inputStocks.set(
              transfer.productId,
              (extensionChanges.inputStocks.get(transfer.productId) ?? 0) -
                transfer.quantity,
            );
            buildingChanges.set(sourceExtensionId, extensionChanges);
            applyTransferToLinkedBuilding(extension, {
              ...transfer,
              buildingId: sourceExtensionId,
              direction: 'out',
            });
          }
          const warehouseDelta =
            sourceExtensionId
              ? 0
              : transfer.direction === 'out'
                ? transfer.quantity
                : -transfer.quantity;
          stockDeltas.set(
            transfer.productId,
            (stockDeltas.get(transfer.productId) ?? 0) + warehouseDelta,
          );
          if (workingStock) {
            workingStock.set(
              transfer.productId,
              (workingStock.get(transfer.productId) ?? 0) + warehouseDelta,
            );
          }
          transportDemandByWarehouse.set(
            warehouseId,
            (transportDemandByWarehouse.get(warehouseId) ?? 0) +
              getTransportDemand(transfer.productId, transfer.quantity),
          );
          if (transfer.direction === 'out') {
            transportedByBuilding.set(
              transfer.buildingId,
              (transportedByBuilding.get(transfer.buildingId) ?? 0) + transfer.quantity,
            );
          }

          const buildingState = linkedStateById.get(transfer.buildingId);
          const definition = getResidenceDefinition(buildingState?.building_type ?? '');
          const genericInput =
            transfer.direction === 'in' &&
            (definition?.inputCapacities?.[transfer.productId] !== undefined ||
              (isWarehouseExtension(buildingState?.building_type ?? '') &&
                definition?.allowedStorageProductIds?.includes(transfer.productId) === true)) &&
            (!definition.selectableInputProductIds ||
              buildingState?.selectedInputProductId === transfer.productId);
          const kind = definition?.kind;
          const column = genericInput
            ? 'input_stock'
            : transfer.direction === 'out' || kind === 'shop'
              ? 'stock'
              : ({
                  tools: 'tool_stock',
                  wood: 'wood_stock',
                  iron: 'iron_stock',
                  charcoal: 'charcoal_stock',
                  sugarcane: 'sugarcane_stock',
                } as Record<string, string>)[transfer.productId];
          if (!column) continue;
          const changes = buildingChanges.get(transfer.buildingId) ?? {
            stock: 0,
            tools: 0,
            wood: 0,
            iron: 0,
            charcoal: 0,
            sugarcane: 0,
            inputStocks: new Map<string, number>(),
          };
          const buildingDelta =
            transfer.direction === 'out' ? -transfer.quantity : transfer.quantity;
          if (column === 'stock') changes.stock += buildingDelta;
          else if (column === 'tool_stock') changes.tools += buildingDelta;
          else if (column === 'wood_stock') changes.wood += buildingDelta;
          else if (column === 'iron_stock') changes.iron += buildingDelta;
          else if (column === 'charcoal_stock') changes.charcoal += buildingDelta;
          else if (column === 'sugarcane_stock') changes.sugarcane += buildingDelta;
          else if (column === 'input_stock') {
            changes.inputStocks.set(
              transfer.productId,
              (changes.inputStocks.get(transfer.productId) ?? 0) + buildingDelta,
            );
          }
          buildingChanges.set(transfer.buildingId, changes);
          if (buildingState) applyTransferToLinkedBuilding(buildingState, transfer);
        }
        warehouseStockDeltas.set(warehouseId, stockDeltas);
      };

      const recordTransportFailure = (warehouseId: string, transportError: unknown) => {
        const errorInfo =
          transportError && typeof transportError === 'object'
            ? (transportError as Record<string, unknown>)
            : {};
        const errorMessage =
          typeof errorInfo.message === 'string' ? errorInfo.message : String(transportError);
        const errorMetadata = [
          typeof errorInfo.code === 'string' ? `SQLSTATE ${errorInfo.code}` : null,
          typeof errorInfo.constraint === 'string' ? `constraint=${errorInfo.constraint}` : null,
          typeof errorInfo.column === 'string' ? `column=${errorInfo.column}` : null,
          typeof errorInfo.detail === 'string' ? errorInfo.detail : null,
        ].filter((value): value is string => value !== null);
        const errorDetail =
          `planning_transfers: ${errorMessage}${errorMetadata.length ? ` (${errorMetadata.join('; ')})` : ''}`.slice(
            0,
            1000,
          );
        console.error(
          `Falha no transporte do armazém ${warehouseId} (planning_transfers):`,
          transportError,
        );
        transportLogRows.push({
          warehouseId,
          buildingId: warehouseId,
          buildingType: 'system',
          productId: '',
          direction: 'out',
          wanted: 0,
          moved: 0,
          workPoints: 0,
          phase: 'internal_error',
          sourceId: null,
          sourceType: null,
          destinationId: null,
          destinationType: null,
          sourceStockBefore: null,
          sourceStockAfter: null,
          destinationStockBefore: null,
          destinationStockAfter: null,
          reason: 'error',
          errorDetail,
        });
      };

      const toLogisticsLink = (building: LinkedBuildingState) => ({
        buildingId: building.id,
        type: building.building_type,
        stock: building.stock,
        galpaoCollectActive: building.galpao_collect_active,
        toolStock: building.toolStock,
        woodStock: building.woodStock,
        ironStock: building.ironStock,
        charcoalStock: building.charcoalStock,
        sugarcaneStock: building.sugarcaneStock,
        inputStocks: building.inputStocks,
        selectedInputProductId: building.selectedInputProductId,
        selectedOutputProductId: building.selectedOutputProductId,
        stockLevels: building.stockLevels,
      });

      for (const warehouse of warehouseRows) {
        const linkedBuildings = (linkedByWarehouse.get(warehouse.id) ?? [])
          .map((building) => linkedStateById.get(building.id))
          .filter(
            (building): building is LinkedBuildingState =>
              building !== undefined && !isWarehouseExtension(building.building_type),
          );
        if (linkedBuildings.length === 0) continue;
        const workPoints = workPointsByWarehouse.get(warehouse.id) ?? 0;
        const inventory = inventoryByWarehouse.get(warehouse.id);
        if (!inventory) {
          throw new Error(`Não foi possível carregar o estoque do armazém ${warehouse.id}.`);
        }
        try {
          const { transfers, attempts } = planTransfersDetailed(
            {
              stock: inventory.stock,
              minimumStock: inventory.minimumStock,
              maximumStock: inventory.maximumStock,
              capacityM3: RESIDENCES[warehouse.building_type].storageCapacityM3 ?? 0,
              workPoints,
              allowedProductIds: RESIDENCES[warehouse.building_type].allowedStorageProductIds,
            },
            linkedBuildings.map(toLogisticsLink),
          );
          recordTransportPlan(warehouse.id, { transfers, attempts });
        } catch (transportError) {
          recordTransportFailure(warehouse.id, transportError);
        }
      }

      const workingStockByWarehouse = new Map<string, Map<string, number>>();
      for (const [warehouseId, inventory] of inventoryByWarehouse) {
        const workingStock = new Map(inventory.stock);
        for (const [productId, delta] of warehouseStockDeltas.get(warehouseId) ?? []) {
          workingStock.set(productId, (workingStock.get(productId) ?? 0) + delta);
        }
        workingStockByWarehouse.set(warehouseId, workingStock);
      }

      const runWarehouseAutomation = (
        warehouse: (typeof warehouseRows)[number],
        options: { collectProduction: boolean; supplyDemand: boolean },
      ) => {
        const inventory = inventoryByWarehouse.get(warehouse.id);
        const workingStock = workingStockByWarehouse.get(warehouse.id);
        if (!inventory || !workingStock) {
          throw new Error(`Não foi possível carregar o estoque do armazém ${warehouse.id}.`);
        }
        const candidates = activeBuildingRows
          .filter(
            (building) =>
              !isWarehouseExtension(building.building_type) &&
              building.created_by === warehouse.created_by &&
              isWithinLinkRadius(
                {
                  type: building.building_type,
                  x: building.tile_x,
                  y: building.tile_y,
                },
                {
                  type: warehouse.building_type,
                  x: warehouse.tile_x,
                  y: warehouse.tile_y,
                },
              ),
          )
          .map((building) => linkedStateById.get(building.id))
          .filter((building): building is LinkedBuildingState => building !== undefined);
        if (candidates.length === 0) return;

        const workPoints = Math.max(
          0,
          (workPointsByWarehouse.get(warehouse.id) ?? 0) -
            (transportDemandByWarehouse.get(warehouse.id) ?? 0),
        );
        const { transfers, attempts } = planTransfersDetailed(
          {
            stock: workingStock,
            minimumStock: inventory.minimumStock,
            maximumStock: inventory.maximumStock,
            capacityM3: RESIDENCES[warehouse.building_type].storageCapacityM3 ?? 0,
            workPoints,
            allowedProductIds: RESIDENCES[warehouse.building_type].allowedStorageProductIds,
          },
          candidates.map(toLogisticsLink),
          options,
        );
        recordTransportPlan(warehouse.id, { transfers, attempts }, workingStock);
      };

      for (const warehouse of warehouseRows) {
        if (!warehouse.collector_active) continue;
        try {
          runWarehouseAutomation(warehouse, {
            collectProduction: true,
            supplyDemand: false,
          });
        } catch (transportError) {
          recordTransportFailure(warehouse.id, transportError);
        }
      }
      for (const warehouse of warehouseRows) {
        if (!supportsWarehouseSupplier(warehouse.building_type) || !warehouse.supplier_active) continue;
        try {
          runWarehouseAutomation(warehouse, {
            collectProduction: false,
            supplyDemand: true,
          });
        } catch (transportError) {
          recordTransportFailure(warehouse.id, transportError);
        }
      }

      for (const galpaoRow of galpaoRows) {
        try {
          const galpao = linkedStateById.get(galpaoRow.id);
          const warehouse = warehouseById.get(galpaoRow.warehouse_id);
          if (!galpao || !warehouse) {
            throw new Error(`O vínculo de abastecimento do Galpão ${galpaoRow.id} está indisponível.`);
          }
          const destinations = activeBuildingRows
            .filter((building) => {
              const kind = RESIDENCES[building.building_type]?.kind;
              return (
                building.created_by === warehouse.created_by &&
                (kind === 'farm' ||
                  kind === 'fishery' ||
                  kind === 'resource' ||
                  kind === 'workshop' ||
                  kind === 'industry') &&
                isWithinLinkRadius(
                  {
                    type: building.building_type,
                    x: building.tile_x,
                    y: building.tile_y,
                  },
                  {
                    type: warehouse.building_type,
                    x: warehouse.tile_x,
                    y: warehouse.tile_y,
                  },
                )
              );
            })
            .map((building) => linkedStateById.get(building.id))
            .filter((building): building is LinkedBuildingState => building !== undefined);
          if (destinations.length === 0) continue;
          const remainingWorkPoints = Math.max(
            0,
            (workPointsByWarehouse.get(warehouse.id) ?? 0) -
              (transportDemandByWarehouse.get(warehouse.id) ?? 0),
          );
          const plan = planWarehouseExtensionSupply(
            toLogisticsLink(galpao),
            destinations.map(toLogisticsLink),
            remainingWorkPoints,
          );
          recordTransportPlan(warehouse.id, plan, undefined, galpao.id);
        } catch (transportError) {
          recordTransportFailure(galpaoRow.warehouse_id, transportError);
        }
      }

      const recordGalpaoCollection = (
        warehouseId: string,
        galpaoId: string,
        plan: ReturnType<typeof planWarehouseExtensionCollection>,
      ) => {
        const balances = new Map<string, number>();
        const getBuildingType = (buildingId: string) =>
          linkedStateById.get(buildingId)?.building_type ??
          warehouseById.get(buildingId)?.building_type ??
          activeBuildingById.get(buildingId)?.building_type ??
          null;
        const getBalance = (buildingId: string, productId: string): number | null => {
          const key = `${buildingId}:${productId}`;
          if (balances.has(key)) return balances.get(key) ?? 0;
          const sourceWarehouse = warehouseById.get(buildingId);
          if (sourceWarehouse) {
            const current =
              workingStockByWarehouse.get(buildingId)?.get(productId) ??
              inventoryByWarehouse.get(buildingId)?.stock.get(productId) ??
              0;
            balances.set(key, current);
            return current;
          }
          const building = linkedStateById.get(buildingId);
          if (!building) return null;
          const balance = getLogisticsLinkProductStock(toLogisticsLink(building), productId);
          balances.set(key, balance);
          return balance;
        };
        for (const attempt of plan.attempts) {
          const attemptedBuilding = linkedStateById.get(attempt.buildingId);
          const attemptedWarehouse = warehouseById.get(attempt.buildingId);
          const attemptedActiveBuilding = activeBuildingById.get(attempt.buildingId);
          const sourceStockBefore = getBalance(attempt.buildingId, attempt.productId);
          const destinationStockBefore = getBalance(galpaoId, attempt.productId);
          const sourceStockAfter =
            sourceStockBefore === null ? null : sourceStockBefore - attempt.moved;
          const destinationStockAfter =
            destinationStockBefore === null
              ? null
              : destinationStockBefore + attempt.moved;
          if (sourceStockAfter !== null) {
            balances.set(`${attempt.buildingId}:${attempt.productId}`, sourceStockAfter);
          }
          if (destinationStockAfter !== null) {
            balances.set(`${galpaoId}:${attempt.productId}`, destinationStockAfter);
          }
          transportLogRows.push({
            warehouseId,
            buildingId: attempt.buildingId,
            buildingType:
              attemptedBuilding?.building_type ??
              attemptedWarehouse?.building_type ??
              attemptedActiveBuilding?.building_type ??
              '',
            productId: attempt.productId,
            direction: attempt.direction,
            wanted: attempt.wanted,
            moved: attempt.moved,
            workPoints: getTransportDemand(attempt.productId, attempt.moved),
            phase: 'galpao_collection',
            sourceId: attempt.buildingId,
            sourceType: getBuildingType(attempt.buildingId),
            destinationId: galpaoId,
            destinationType: 'galpao',
            sourceStockBefore,
            sourceStockAfter,
            destinationStockBefore,
            destinationStockAfter,
            reason: attempt.reason,
            errorDetail: null,
          });
        }
        const galpao = linkedStateById.get(galpaoId);
        if (!galpao) throw new Error(`O Galpão ${galpaoId} não foi carregado.`);
        for (const transfer of plan.transfers) {
          if (transfer.direction !== 'out') {
            throw new Error('A coleta ativa do Galpão gerou uma transferência inválida.');
          }
          const source = linkedStateById.get(transfer.buildingId);
          const sourceWarehouse = warehouseById.get(transfer.buildingId);
          const warehouseSource =
            sourceWarehouse?.building_type === 'warehouse' ? sourceWarehouse : undefined;
          if (!source && !warehouseSource) {
            throw new Error(`A origem ${transfer.buildingId} não foi carregada.`);
          }
          if (warehouseSource) {
            const sourceWorkingStock = workingStockByWarehouse.get(warehouseSource.id);
            if (!sourceWorkingStock) {
              throw new Error(`Não foi possível carregar o estoque do armazém ${warehouseSource.id}.`);
            }
            const sourceDeltas =
              warehouseStockDeltas.get(warehouseSource.id) ?? new Map<string, number>();
            applyWarehouseStockDelta(
              warehouseSource.id,
              transfer.productId,
              -transfer.quantity,
              sourceWorkingStock,
              sourceDeltas,
            );
            warehouseStockDeltas.set(warehouseSource.id, sourceDeltas);
          } else if (source) {
            const sourceChanges = buildingChanges.get(source.id) ?? {
              stock: 0,
              tools: 0,
              wood: 0,
              iron: 0,
              charcoal: 0,
              sugarcane: 0,
              inputStocks: new Map<string, number>(),
            };
            if (isWarehouseExtension(source.building_type)) {
              sourceChanges.inputStocks.set(
                transfer.productId,
                (sourceChanges.inputStocks.get(transfer.productId) ?? 0) -
                  transfer.quantity,
              );
            } else {
              sourceChanges.stock -= transfer.quantity;
            }
            buildingChanges.set(source.id, sourceChanges);
          }
          const galpaoChanges = buildingChanges.get(galpaoId) ?? {
            stock: 0,
            tools: 0,
            wood: 0,
            iron: 0,
            charcoal: 0,
            sugarcane: 0,
            inputStocks: new Map<string, number>(),
          };
          galpaoChanges.inputStocks.set(
            transfer.productId,
            (galpaoChanges.inputStocks.get(transfer.productId) ?? 0) +
              transfer.quantity,
          );
          buildingChanges.set(galpaoId, galpaoChanges);
          transportDemandByWarehouse.set(
            warehouseId,
            (transportDemandByWarehouse.get(warehouseId) ?? 0) +
              getTransportDemand(transfer.productId, transfer.quantity),
          );
          transportedByBuilding.set(
            transfer.buildingId,
            (transportedByBuilding.get(transfer.buildingId) ?? 0) + transfer.quantity,
          );
          if (source) applyTransferToLinkedBuilding(source, transfer);
          applyTransferToLinkedBuilding(galpao, {
            ...transfer,
            buildingId: galpaoId,
            direction: 'in',
          });
        }
      };
      for (const galpaoRow of activeGalpaoRows) {
        try {
          const galpao = linkedStateById.get(galpaoRow.id);
          const warehouse = warehouseById.get(galpaoRow.warehouse_id);
          if (!galpao || !warehouse) {
            throw new Error(`O vínculo de coleta do Galpão ${galpaoRow.id} está indisponível.`);
          }
          const sources: LogisticsLink[] = activeBuildingRows
            .filter(
              (building) =>
                building.id !== galpaoRow.id &&
                building.created_by === galpaoRow.created_by &&
                isWithinLinkRadius(
                  {
                    type: building.building_type,
                    x: building.tile_x,
                    y: building.tile_y,
                  },
                  { type: 'galpao', x: galpaoRow.tile_x, y: galpaoRow.tile_y },
                ),
            )
            .map((building) => linkedStateById.get(building.id))
            .filter((building): building is LinkedBuildingState => building !== undefined);
          const sourceInventories = new Map<
            string,
            { stock: Map<string, number>; minimumStock: Map<string, number> }
          >();
          const nearbyWarehouses = warehouseRows.filter(
            (candidate) =>
              candidate.building_type === 'warehouse' &&
              candidate.created_by === galpaoRow.created_by &&
              isWithinLinkRadius(
                {
                  type: candidate.building_type,
                  x: candidate.tile_x,
                  y: candidate.tile_y,
                },
                { type: 'galpao', x: galpaoRow.tile_x, y: galpaoRow.tile_y },
              ),
          );
          for (const candidate of nearbyWarehouses) {
            const inventory = inventoryByWarehouse.get(candidate.id);
            if (!inventory) {
              throw new Error(`Não foi possível carregar o estoque do armazém ${candidate.id}.`);
            }
            const stock = new Map(inventory.stock);
            for (const [productId, delta] of warehouseStockDeltas.get(candidate.id) ?? []) {
              stock.set(productId, (stock.get(productId) ?? 0) + delta);
            }
            sourceInventories.set(candidate.id, {
              stock,
              minimumStock: inventory.minimumStock,
            });
            sources.push({
              buildingId: candidate.id,
              type: 'warehouse',
              stock: 0,
            });
          }
          const remainingWorkPoints = Math.max(
            0,
            (workPointsByWarehouse.get(warehouse.id) ?? 0) -
              (transportDemandByWarehouse.get(warehouse.id) ?? 0),
          );
          const plan = planWarehouseExtensionCollection(
            {
              ...toLogisticsLink(galpao),
              galpaoEqualizationActive: galpaoRow.galpao_equalization_active,
            },
            sources,
            remainingWorkPoints,
            sourceInventories,
          );
          recordGalpaoCollection(warehouse.id, galpao.id, plan);
        } catch (transportError) {
          recordTransportFailure(galpaoRow.warehouse_id, transportError);
        }
      }

      for (const warehouse of warehouseRows) {
        const extensions = (linkedByWarehouse.get(warehouse.id) ?? [])
          .map((building) => linkedStateById.get(building.id))
          .filter(
            (building): building is LinkedBuildingState =>
              building !== undefined && isWarehouseExtension(building.building_type),
          );
        if (extensions.length === 0) continue;
        try {
          const inventory = inventoryByWarehouse.get(warehouse.id);
          const workingStock = workingStockByWarehouse.get(warehouse.id);
          if (!inventory || !workingStock) {
            throw new Error(`Não foi possível carregar o estoque do armazém ${warehouse.id}.`);
          }
          const workPoints = Math.max(
            0,
            (workPointsByWarehouse.get(warehouse.id) ?? 0) -
              (transportDemandByWarehouse.get(warehouse.id) ?? 0),
          );
          const { transfers, attempts } = planTransfersDetailed(
            {
              stock: workingStock,
              minimumStock: inventory.minimumStock,
              maximumStock: inventory.maximumStock,
              capacityM3: RESIDENCES[warehouse.building_type].storageCapacityM3 ?? 0,
              workPoints,
              allowedProductIds: RESIDENCES[warehouse.building_type].allowedStorageProductIds,
            },
            extensions.map(toLogisticsLink),
            { collectProduction: false, supplyDemand: true },
          );
          recordTransportPlan(warehouse.id, { transfers, attempts }, workingStock);
        } catch (transportError) {
          recordTransportFailure(warehouse.id, transportError);
        }
      }

      for (const center of warehouseRows) {
        if (!center.equalization_active) continue;
        try {
          const participants: WarehouseEqualizationState[] = allWarehouseRows
            .filter(
              (warehouse) =>
                warehouse.created_by === center.created_by &&
                isWithinLinkRadius(
                  {
                    type: warehouse.building_type,
                    x: warehouse.tile_x,
                    y: warehouse.tile_y,
                  },
                  {
                    type: center.building_type,
                    x: center.tile_x,
                    y: center.tile_y,
                  },
                ),
            )
            .map((warehouse) => {
              const inventory = inventoryByWarehouse.get(warehouse.id);
              const workingStock = workingStockByWarehouse.get(warehouse.id);
              if (!inventory || !workingStock) {
                throw new Error(`Não foi possível carregar o estoque do armazém ${warehouse.id}.`);
              }
              return {
                id: warehouse.id,
                ownerId: warehouse.created_by,
                type: warehouse.building_type,
                x: warehouse.tile_x,
                y: warehouse.tile_y,
                enabled: warehouse.id === center.id,
                active: warehouse.active,
                capacityM3: RESIDENCES[warehouse.building_type].storageCapacityM3 ?? 0,
                workPoints: Math.max(
                  0,
                  warehouse.active
                    ? (workPointsByWarehouse.get(warehouse.id) ?? 0) -
                      (transportDemandByWarehouse.get(warehouse.id) ?? 0)
                    : 0,
                ),
                workPointsOwnerId: warehouse.id,
                stock: workingStock,
                minimumStock: inventory.minimumStock,
                maximumStock: inventory.maximumStock,
              };
            });
          const transfers = planWarehouseEqualization(participants);
          for (const transfer of transfers) {
            const source = warehouseById.get(transfer.sourceId);
            const destination = warehouseById.get(transfer.destinationId);
            const sourceStock = workingStockByWarehouse.get(transfer.sourceId);
            const destinationStock = workingStockByWarehouse.get(transfer.destinationId);
            if (!source || !destination || !sourceStock || !destinationStock) {
              throw new Error('A origem ou o destino da equalização não está disponível.');
            }
            const sourceStockBefore = sourceStock.get(transfer.productId) ?? 0;
            const destinationStockBefore = destinationStock.get(transfer.productId) ?? 0;
            const sourceDeltas =
              warehouseStockDeltas.get(source.id) ?? new Map<string, number>();
            const destinationDeltas =
              warehouseStockDeltas.get(destination.id) ?? new Map<string, number>();
            applyWarehouseStockDelta(
              source.id,
              transfer.productId,
              -transfer.quantity,
              sourceStock,
              sourceDeltas,
            );
            applyWarehouseStockDelta(
              destination.id,
              transfer.productId,
              transfer.quantity,
              destinationStock,
              destinationDeltas,
            );
            warehouseStockDeltas.set(source.id, sourceDeltas);
            warehouseStockDeltas.set(destination.id, destinationDeltas);
            transportDemandByWarehouse.set(
              transfer.workPointsOwnerId,
              (transportDemandByWarehouse.get(transfer.workPointsOwnerId) ?? 0) +
                transfer.workPoints,
            );
            transportLogRows.push({
              warehouseId: transfer.workPointsOwnerId,
              buildingId: destination.id,
              buildingType: destination.building_type,
              productId: transfer.productId,
              direction: 'out',
              wanted: transfer.wanted,
              moved: transfer.quantity,
              workPoints: transfer.workPoints,
              phase: 'warehouse_equalization',
              sourceId: source.id,
              sourceType: source.building_type,
              destinationId: destination.id,
              destinationType: destination.building_type,
              sourceStockBefore,
              sourceStockAfter: sourceStockBefore - transfer.quantity,
              destinationStockBefore,
              destinationStockAfter: destinationStockBefore + transfer.quantity,
              reason: transfer.reason,
              errorDetail: null,
            });
          }
        } catch (transportError) {
          recordTransportFailure(center.id, transportError);
        }
      }

      const workingGalpaoStockById = new Map<string, Map<string, number>>();
      for (const galpao of equalizationGalpaoRows) {
        const linkedState = linkedStateById.get(galpao.id);
        workingGalpaoStockById.set(
          galpao.id,
          linkedState
            ? new Map(Object.entries(linkedState.inputStocks))
            : new Map(galpaoInventoryById.get(galpao.id) ?? []),
        );
      }
      const applyGalpaoEqualizationDelta = (
        buildingId: string,
        productId: string,
        quantity: number,
      ) => {
        const stock = workingGalpaoStockById.get(buildingId);
        if (!stock) {
          throw new Error(`Não foi possível carregar o estoque do Galpão ${buildingId}.`);
        }
        const current = stock.get(productId) ?? 0;
        if (current + quantity < 0) {
          throw new Error(`Estoque insuficiente no Galpão ${buildingId} para ${productId}.`);
        }
        stock.set(productId, current + quantity);
        const changes = buildingChanges.get(buildingId) ?? {
          stock: 0,
          tools: 0,
          wood: 0,
          iron: 0,
          charcoal: 0,
          sugarcane: 0,
          inputStocks: new Map<string, number>(),
        };
        changes.inputStocks.set(
          productId,
          (changes.inputStocks.get(productId) ?? 0) + quantity,
        );
        buildingChanges.set(buildingId, changes);
        const linkedState = linkedStateById.get(buildingId);
        if (linkedState) {
          applyTransferToLinkedBuilding(linkedState, {
            buildingId,
            productId,
            quantity: Math.abs(quantity),
            direction: quantity < 0 ? 'out' : 'in',
          });
        }
      };
      for (const center of equalizationGalpaoRows) {
        if (!center.active || !center.galpao_equalization_active) continue;
        try {
          const participants: WarehouseEqualizationState[] = equalizationGalpaoRows
            .filter(
              (galpao) =>
                galpao.created_by === center.created_by &&
                isWithinLinkRadius(
                  { type: 'galpao', x: galpao.tile_x, y: galpao.tile_y },
                  { type: 'galpao', x: center.tile_x, y: center.tile_y },
                ),
            )
            .map((galpao) => {
              const stock = workingGalpaoStockById.get(galpao.id);
              if (!stock) {
                throw new Error(`Não foi possível carregar o estoque do Galpão ${galpao.id}.`);
              }
              const workPointsOwnerId = galpao.warehouse_id ?? galpao.id;
              return {
                id: galpao.id,
                ownerId: galpao.created_by,
                type: 'galpao',
                x: galpao.tile_x,
                y: galpao.tile_y,
                enabled: galpao.id === center.id,
                active: galpao.active,
                capacityM3: RESIDENCES.galpao.storageCapacityM3 ?? 0,
                workPoints: Math.max(
                  0,
                  galpao.warehouse_active
                    ? (workPointsByWarehouse.get(workPointsOwnerId) ?? 0) -
                      (transportDemandByWarehouse.get(workPointsOwnerId) ?? 0)
                    : 0,
                ),
                workPointsOwnerId,
                stock,
                minimumStock: new Map<string, number>(),
                maximumStock: new Map<string, number | null>(),
              };
            });
          const transfers = planWarehouseEqualization(participants);
          for (const transfer of transfers) {
            const source = equalizationGalpaoRows.find(
              (galpao) => galpao.id === transfer.sourceId,
            );
            const destination = equalizationGalpaoRows.find(
              (galpao) => galpao.id === transfer.destinationId,
            );
            if (!source || !destination) {
              throw new Error('A origem ou o destino da equalização entre Galpões não está disponível.');
            }
            const sourceStock =
              workingGalpaoStockById.get(source.id)?.get(transfer.productId) ?? 0;
            const destinationStock =
              workingGalpaoStockById.get(destination.id)?.get(transfer.productId) ?? 0;
            applyGalpaoEqualizationDelta(source.id, transfer.productId, -transfer.quantity);
            applyGalpaoEqualizationDelta(destination.id, transfer.productId, transfer.quantity);
            transportDemandByWarehouse.set(
              transfer.workPointsOwnerId,
              (transportDemandByWarehouse.get(transfer.workPointsOwnerId) ?? 0) +
                transfer.workPoints,
            );
            transportLogRows.push({
              warehouseId: transfer.workPointsOwnerId,
              buildingId: destination.id,
              buildingType: 'galpao',
              productId: transfer.productId,
              direction: 'out',
              wanted: transfer.wanted,
              moved: transfer.quantity,
              workPoints: transfer.workPoints,
              phase: 'galpao_equalization',
              sourceId: source.id,
              sourceType: 'galpao',
              destinationId: destination.id,
              destinationType: 'galpao',
              sourceStockBefore: sourceStock,
              sourceStockAfter: sourceStock - transfer.quantity,
              destinationStockBefore: destinationStock,
              destinationStockAfter: destinationStock + transfer.quantity,
              reason: transfer.reason,
              errorDetail: null,
            });
          }
        } catch (transportError) {
          recordTransportFailure(center.warehouse_id ?? center.id, transportError);
        }
      }

      const stockDeltaRows = [...warehouseStockDeltas].flatMap(([warehouseId, deltas]) =>
        [...deltas]
          .filter(([, quantity]) => quantity !== 0)
          .map(([productId, quantity]) => ({ warehouseId, productId, quantity })),
      );
      for (const change of stockDeltaRows) {
        const currentStock =
          inventoryByWarehouse.get(change.warehouseId)?.stock.get(change.productId) ?? 0;
        if (currentStock + change.quantity < 0) {
          throw new Error(
            `Estoque insuficiente no armazém ${change.warehouseId} para ${change.productId}.`,
          );
        }
      }
      const stockWrites = planWarehouseStockWrites(
        stockDeltaRows,
        new Map(
          [...inventoryByWarehouse].map(([warehouseId, inventory]) => [
            warehouseId,
            inventory.existingStockProducts,
          ]),
        ),
      );

      if (warehouseIds.length > 0) {
        await client.query(
          `DELETE FROM warehouse_transport_log
           WHERE warehouse_id = ANY($1::uuid[]) AND day < $2::date - 30`,
          [warehouseIds, state.day],
        );
      }
      if (transportLogRows.length > 0) {
        await client.query(
          `INSERT INTO warehouse_transport_log
             (warehouse_id, day, linked_id, linked_type, product_id, direction, wanted, moved, work_points,
              phase, source_id, source_type, destination_id, destination_type,
              source_stock_before, source_stock_after, destination_stock_before, destination_stock_after,
              reason, error_detail)
           SELECT batch.warehouse_id, $1::date, batch.building_id, batch.building_type,
                  batch.product_id, batch.direction, batch.wanted, batch.moved, batch.work_points,
                  batch.phase, batch.source_id, batch.source_type, batch.destination_id,
                  batch.destination_type, batch.source_stock_before, batch.source_stock_after,
                  batch.destination_stock_before, batch.destination_stock_after,
                  batch.reason, batch.error_detail
           FROM UNNEST(
             $2::uuid[], $3::uuid[], $4::text[], $5::text[], $6::text[],
             $7::integer[], $8::integer[], $9::double precision[], $10::text[],
             $11::uuid[], $12::text[], $13::uuid[], $14::text[],
             $15::integer[], $16::integer[], $17::integer[], $18::integer[],
             $19::text[], $20::text[]
           ) AS batch(
             warehouse_id, building_id, building_type, product_id, direction,
             wanted, moved, work_points, phase, source_id, source_type,
             destination_id, destination_type, source_stock_before, source_stock_after,
             destination_stock_before, destination_stock_after, reason, error_detail
           )`,
          [
            state.day,
            transportLogRows.map((row) => row.warehouseId),
            transportLogRows.map((row) => row.buildingId),
            transportLogRows.map((row) => row.buildingType),
            transportLogRows.map((row) => row.productId),
            transportLogRows.map((row) => row.direction),
            transportLogRows.map((row) => row.wanted),
            transportLogRows.map((row) => row.moved),
            transportLogRows.map((row) => row.workPoints),
            transportLogRows.map((row) => row.phase),
            transportLogRows.map((row) => row.sourceId),
            transportLogRows.map((row) => row.sourceType),
            transportLogRows.map((row) => row.destinationId),
            transportLogRows.map((row) => row.destinationType),
            transportLogRows.map((row) => row.sourceStockBefore),
            transportLogRows.map((row) => row.sourceStockAfter),
            transportLogRows.map((row) => row.destinationStockBefore),
            transportLogRows.map((row) => row.destinationStockAfter),
            transportLogRows.map((row) => row.reason),
            transportLogRows.map((row) => row.errorDetail),
          ],
        );
      }
      if (stockWrites.updates.length > 0) {
        const { rowCount } = await client.query(
          `UPDATE warehouse_stock AS current
           SET quantity = current.quantity + changes.quantity
           FROM UNNEST($1::uuid[], $2::text[], $3::integer[])
             AS changes(warehouse_id, product_id, quantity)
           WHERE current.building_id = changes.warehouse_id
             AND current.product_id = changes.product_id
             AND current.quantity + changes.quantity >= 0`,
          [
            stockWrites.updates.map((row) => row.warehouseId),
            stockWrites.updates.map((row) => row.productId),
            stockWrites.updates.map((row) => row.quantity),
          ],
        );
        if (rowCount !== stockWrites.updates.length) {
          throw new Error('O estoque de um armazém mudou durante o transporte diário.');
        }
      }
      if (stockWrites.inserts.length > 0) {
        const { rowCount } = await client.query(
          `INSERT INTO warehouse_stock (building_id, product_id, quantity)
           SELECT changes.warehouse_id, changes.product_id, changes.quantity
           FROM UNNEST($1::uuid[], $2::text[], $3::integer[])
             AS changes(warehouse_id, product_id, quantity)
           ON CONFLICT (building_id, product_id) DO UPDATE
           SET quantity = warehouse_stock.quantity + EXCLUDED.quantity`,
          [
            stockWrites.inserts.map((row) => row.warehouseId),
            stockWrites.inserts.map((row) => row.productId),
            stockWrites.inserts.map((row) => row.quantity),
          ],
        );
        if (rowCount !== stockWrites.inserts.length) {
          throw new Error('Não foi possível gravar o estoque recebido pelos armazéns.');
        }
      }

      if (buildingChanges.size > 0) {
        const buildingIds = [...buildingChanges.keys()];
        const { rowCount } = await client.query(
          `UPDATE all_buildings building
           SET stock = building.stock + changes.stock,
               tool_stock = building.tool_stock + changes.tools,
               wood_stock = building.wood_stock + changes.wood,
               iron_stock = building.iron_stock + changes.iron,
               charcoal_stock = building.charcoal_stock + changes.charcoal,
               sugarcane_stock = building.sugarcane_stock + changes.sugarcane
           FROM UNNEST(
             $1::uuid[], $2::integer[], $3::integer[],
             $4::integer[], $5::integer[], $6::integer[], $7::integer[]
           ) AS changes(id, stock, tools, wood, iron, charcoal, sugarcane)
           WHERE building.id = changes.id`,
          [
            buildingIds,
            buildingIds.map((id) => buildingChanges.get(id)?.stock ?? 0),
            buildingIds.map((id) => buildingChanges.get(id)?.tools ?? 0),
            buildingIds.map((id) => buildingChanges.get(id)?.wood ?? 0),
            buildingIds.map((id) => buildingChanges.get(id)?.iron ?? 0),
            buildingIds.map((id) => buildingChanges.get(id)?.charcoal ?? 0),
            buildingIds.map((id) => buildingChanges.get(id)?.sugarcane ?? 0),
          ],
        );
        if (rowCount !== buildingIds.length) {
          throw new Error('Uma construção ligada mudou durante o transporte diário.');
        }
        const inputChanges = [...buildingChanges].flatMap(([buildingId, changes]) =>
          [...changes.inputStocks]
            .filter(([, quantity]) => quantity !== 0)
            .map(([productId, quantity]) => ({ buildingId, productId, quantity })),
        );
        const inputRemovals = inputChanges.filter((change) => change.quantity < 0);
        if (inputRemovals.length > 0) {
          const { rowCount } = await client.query(
            `UPDATE building_input_stock AS current
             SET quantity = current.quantity + changes.quantity
             FROM UNNEST($1::uuid[], $2::text[], $3::integer[])
               AS changes(building_id, product_id, quantity)
             WHERE current.building_id = changes.building_id
               AND current.product_id = changes.product_id
               AND current.quantity + changes.quantity >= 0`,
            [
              inputRemovals.map((change) => change.buildingId),
              inputRemovals.map((change) => change.productId),
              inputRemovals.map((change) => change.quantity),
            ],
          );
          if (rowCount !== inputRemovals.length) {
            throw new Error('O estoque de uma extensão mudou durante o transporte.');
          }
        }
        const inputAdditions = inputChanges.filter((change) => change.quantity > 0);
        if (inputAdditions.length > 0) {
          await client.query(
            `INSERT INTO building_input_stock (building_id, product_id, quantity)
             SELECT batch.building_id, batch.product_id, batch.quantity
             FROM UNNEST($1::uuid[], $2::text[], $3::integer[])
               AS batch(building_id, product_id, quantity)
             ON CONFLICT (building_id, product_id) DO UPDATE
             SET quantity = building_input_stock.quantity + EXCLUDED.quantity`,
            [
              inputAdditions.map((change) => change.buildingId),
              inputAdditions.map((change) => change.productId),
              inputAdditions.map((change) => change.quantity),
            ],
          );
        }
        changed = true;
      }

      for (const [buildingId, transported] of transportedByBuilding) {
        const entry = productionByBuilding.get(buildingId) ?? { buildingId };
        entry.transported = transported;
        productionByBuilding.set(buildingId, entry);
      }
      await logProductionBatch(client, state.day, [...productionByBuilding.values()]);
      await logWarehouseDemandBatch(
        client,
        [...transportDemandByWarehouse].map(([warehouseId, demand]) => ({
          warehouseId,
          day: state.day,
          demand,
        })),
      );
      });
      } catch (economyError) {
        await client.query('ROLLBACK TO SAVEPOINT daily_economy');
        console.error('Falha na economia diária (folha e obras foram preservadas):', economyError);
      }
      await client.query('UPDATE world_state SET last_payroll_day = $1 WHERE id = 1', [state.day]);
      await client.query(
        `DELETE FROM warehouse_payroll_history
         WHERE day < $1::date - $2::integer`,
        [state.day, LEADERBOARD_HISTORY_DAYS - 1],
      );
      await client.query(
        `DELETE FROM building_payroll_history
         WHERE day < $1::date - $2::integer`,
        [state.day, LEADERBOARD_HISTORY_DAYS - 1],
      );
      await client.query(
        `DELETE FROM residence_rent_history
         WHERE day < $1::date - $2::integer`,
        [state.day, LEADERBOARD_HISTORY_DAYS - 1],
      );
      await client.query(
        `DELETE FROM warehouse_trade_history
         WHERE day < $1::date - $2::integer`,
        [state.day, LEADERBOARD_HISTORY_DAYS - 1],
      );
      await client.query(
        `DELETE FROM production_history
         WHERE day < $1::date - $2::integer`,
        [state.day, LEADERBOARD_HISTORY_DAYS - 1],
      );
      await client.query(
        `DELETE FROM player_investment_history
         WHERE day < $1::date - $2::integer`,
        [state.day, LEADERBOARD_HISTORY_DAYS - 1],
      );
      await client.query(
        `DELETE FROM production_input_history
         WHERE day < $1::date - 34`,
        [state.day],
      );
      await client.query(
        `DELETE FROM product_cost_history
         WHERE day < $1::date - 34`,
        [state.day],
      );
    }

    if (state.hour >= 18 && (state.last_spoilage === null || state.last_spoilage < state.day)) {
      await client.query('SAVEPOINT inventory_spoilage');
      try {
        const spoiled = await applyDailySpoilage(client, state.day);
        await client.query('UPDATE world_state SET last_spoilage_day = $1::date WHERE id = 1', [state.day]);
        await client.query('RELEASE SAVEPOINT inventory_spoilage');
        if (spoiled) changed = true;
      } catch (spoilageError) {
        await client.query('ROLLBACK TO SAVEPOINT inventory_spoilage');
        console.error(`Falha na deterioração diária do estoque (${state.day}):`, spoilageError);
      }
    }

    if (state.hour >= 12 && (state.last_alloc === null || state.last_alloc < state.day)) {
      const allocationCounts = emptyPerformanceCounts();
      await measurePerformanceStage(
        'alocação de empregos',
        '12:00',
        state.day,
        performanceCycleId,
        allocationCounts,
        async () => {
      const currentMonth = Number(state.day.slice(5, 7));
      const { rows: automationCandidates } = await client.query<{
        id: string;
        phase: Crop['phase'] | null;
        enabled: boolean;
        months: number[];
      }>(
        `SELECT id, crop_phase AS phase,
                farm_auto_planting_enabled AS enabled,
                farm_auto_planting_months AS months
         FROM all_buildings
         WHERE building_type = ANY($1::text[]) AND status = 'completed' AND crop_phase IS NULL
           AND farm_auto_planting_enabled = true`,
        [AUTOMATABLE_FARM_TYPES],
      );
      const farmsToPlant = automationCandidates
        .filter((farm) =>
          shouldStartAutomatedCrop(
            {
              enabled: farm.enabled,
              plantingMonths: farm.months,
            },
            farm.phase,
            currentMonth,
          ),
        )
        .map((farm) => farm.id);
      if (farmsToPlant.length > 0) {
        await client.query(
          `UPDATE all_buildings
           SET crop_phase = 'growing', crop_planted_day = $2::date,
               crop_ratio_sum = 0, crop_days = 0, crop_yield = 0, crop_harvested = 0
           WHERE id = ANY($1::uuid[]) AND crop_phase IS NULL`,
          [farmsToPlant, state.day],
        );
        changed = true;
      }
      const { rows } = await client.query<ResidentialBuildingRow & { created_by: string }>(
        `SELECT ${ALL_BUILDING_COLUMNS}, created_by FROM all_buildings`,
      );
      Object.assign(allocationCounts, getPerformanceEntityCounts(rows));
      const rowsById = new Map(rows.map((row) => [row.id, row]));
      const wellbeingByCity = getCityWellbeingById(rows);
      const autoWarehouseIds = rows
        .filter(
          (row) =>
            row.max_work_points_enabled &&
            row.status === 'completed' &&
            getMaxWorkPointsMode(row.building_type) === 'warehouse',
        )
        .map((row) => row.id);
      const { rows: warehouseDemandRows } = autoWarehouseIds.length > 0
        ? await client.query<{
            building_id: string;
            demand: number;
            month_average: number;
            work_points: number;
          }>(
            `SELECT warehouse.building_id::text,
                    COALESCE(latest.demand, 0)::float8 AS demand,
                    COALESCE(monthly.month_average, 0)::float8 AS month_average,
                    COALESCE(production.work_points, 0)::float8 AS work_points
             FROM UNNEST($1::uuid[]) AS warehouse(building_id)
             LEFT JOIN LATERAL (
               SELECT demand.day, demand.demand
               FROM warehouse_demand demand
               WHERE demand.building_id = warehouse.building_id
                 AND demand.day > $2::date - 30
               ORDER BY demand.day DESC
               LIMIT 1
             ) latest ON true
             LEFT JOIN production_history production
               ON production.building_id = warehouse.building_id
              AND production.day = latest.day
             LEFT JOIN LATERAL (
               SELECT SUM(demand.demand) / 30.0 AS month_average
               FROM warehouse_demand demand
               WHERE demand.building_id = warehouse.building_id
                 AND demand.day > $2::date - 30
             ) monthly ON true`,
            [autoWarehouseIds, state.day],
          )
        : { rows: [] };
      const warehouseActivityById = new Map(
        warehouseDemandRows.map((row) => [
          row.building_id,
          {
            demand: row.demand,
            monthAverage: row.month_average,
            workPoints: row.work_points,
          },
        ]),
      );
      const buildings = rows.map((row) => {
        if (
          row.status === 'completed' &&
          !row.max_work_points_enabled &&
          row.farm_auto_planting_enabled &&
          row.crop_phase === 'harvesting' &&
          row.farm_harvest_workers_by_end_date
        ) {
          const technique = row.average_worker_technique ??
            getWorkerTechnique(wellbeingByCity.get(row.city_id) ?? 0);
          const desiredWorkers = getWorkersForWorkPoints(
            getFarmHarvestWorkPointsTarget(
              row.building_type,
              row.crop_yield,
              row.crop_harvested,
              state.day,
              row.farm_harvest_deadline_months,
            ),
            row.work_hours_per_day,
            technique,
            getMaxDesiredWorkers(row.building_type, row.status),
          );
          return {
            ...mapResidentialBuilding(
              { ...row, desired_workers: desiredWorkers },
              wellbeingByCity.get(row.city_id) ?? 0,
            ),
            ownerId: row.created_by,
          };
        }
        if (!row.max_work_points_enabled || row.status !== 'completed') {
          return {
            ...mapResidentialBuilding(row, wellbeingByCity.get(row.city_id) ?? 0),
            ownerId: row.created_by,
          };
        }
        const warehouseActivity = warehouseActivityById.get(row.id);
        const maxWorkPointsTarget = getMaxWorkPointsTarget(
          row,
          warehouseActivity?.demand ?? 0,
          warehouseActivity?.monthAverage ?? 0,
          warehouseActivity?.workPoints ?? 0,
        );
        const technique = row.average_worker_technique ??
          getWorkerTechnique(wellbeingByCity.get(row.city_id) ?? 0);
        const desiredWorkers = getWorkersForWorkPoints(
          maxWorkPointsTarget,
          row.work_hours_per_day,
          technique,
          getMaxDesiredWorkers(row.building_type, row.status),
        );
        return {
          ...mapResidentialBuilding(
            {
              ...row,
              desired_workers: desiredWorkers,
              max_work_points_target: maxWorkPointsTarget,
            },
            wellbeingByCity.get(row.city_id) ?? 0,
          ),
          ownerId: row.created_by,
        };
      });
      const employmentSettings = buildings.map((building) => ({
        id: building.id,
        desiredWorkers: building.desiredWorkers,
        maxWorkPointsTarget: building.maxWorkPointsTarget,
        wage: building.wage,
      }));
      if (employmentSettings.length > 0) {
        const { rowCount } = await client.query(
          `UPDATE all_buildings building
           SET desired_workers = settings.desired_workers,
               max_work_points_target = settings.max_work_points_target,
               wage = settings.wage
           FROM UNNEST($1::uuid[], $2::integer[], $3::integer[], $4::numeric[])
             AS settings(id, desired_workers, max_work_points_target, wage)
           WHERE building.id = settings.id
             AND (building.desired_workers IS DISTINCT FROM settings.desired_workers
               OR building.max_work_points_target IS DISTINCT FROM settings.max_work_points_target
               OR building.wage IS DISTINCT FROM settings.wage)`,
          [
            employmentSettings.map((building) => building.id),
            employmentSettings.map((building) => building.desiredWorkers),
            employmentSettings.map((building) => building.maxWorkPointsTarget),
            employmentSettings.map((building) => building.wage),
          ],
        );
        if (rowCount && rowCount > 0) changed = true;
      }
      const completedResidences = buildings.filter(
        (building) =>
          building.active &&
          building.status === 'completed' &&
          getResidenceDefinition(building.type)?.kind === 'residence',
      );
      const ownerPatrimonies = await getPlayerTotalPatrimonies(
        client,
        buildings.map((building) => building.ownerId),
      );
      const temporaryWorkerPools = await getTemporaryWorkerPools(
        client,
        [...new Set(buildings.map((building) => building.cityId))],
        ownerPatrimonies,
      );
      const fixedResidentWorkplaceIds = getFixedResidentWorkplaceIds(completedResidences);
      const activeResidentsByResidence = await getActiveResidentCounts(client);
      const { rows: extraordinaryWorkers } = await client.query<{
        id: string;
        residence_id: string;
        qualification: number;
      }>(
        `SELECT id, residence_id, qualification::float8 AS qualification
         FROM extraordinary_residents
         WHERE status = 'active'
         ORDER BY residence_id, qualification DESC, id`,
      );
      const { rows: activeQualificationRows } = await client.query<{
        residence_id: string;
        average_qualification: number;
      }>(
        `SELECT residence_id,
                (SUM(people * average_qualification) / NULLIF(SUM(people), 0))::float8
                  AS average_qualification
         FROM resident_population_groups
         WHERE status = 'active'
         GROUP BY residence_id`,
      );
      const activeQualificationByResidence = new Map(
        activeQualificationRows.map((row) => [row.residence_id, row.average_qualification]),
      );
      const employmentOffers: ResidenceEmploymentOffer[] = buildings.flatMap((building) => {
        if (!building.active) return [];
        if (
          getResidenceDefinition(building.type)?.kind === 'residence' &&
          building.status !== 'under_construction'
        ) {
          return [];
        }
        const desiredWorkers = Math.min(
          building.desiredWorkers,
          getMaxDesiredWorkers(building.type, building.status),
        );
        const vacancies = Math.max(0, desiredWorkers - building.employed);
        return vacancies > 0
          ? [{
              cityId: building.cityId,
              type: building.type,
              x: building.x,
              y: building.y,
              wage: building.wage,
              vacancies,
              ...(isSchoolType(building.type)
                ? { minimumWorkerQualification: building.schoolMinimumTeacherQualification }
                : {}),
            }]
          : [];
      });
      const residenceAppeals = calculateResidenceAppealsFromIncome(
        completedResidences.map((building) => {
          const definition = RESIDENCES[building.type];
          return {
            id: building.id,
            cityId: building.cityId,
            type: building.type,
            x: building.x + definition.width / 2,
            y: building.y + definition.height / 2,
            salaryAverage: building.averageIncome,
            employed: building.employed,
            occupants: building.occupants,
            capacity: definition.capacity,
            ownerPatrimony: getPlayerTotalPatrimony(ownerPatrimonies, building.ownerId),
            constructionAppeal: definition.localAppeal,
          };
        }),
        employmentOffers,
      );
      const residences = completedResidences
        .filter((building) => building.occupants > 0)
        .map((building) => {
          const appeal = residenceAppeals.get(building.id);
          if (!appeal) {
            throw new Error(`Não foi possível calcular o apreço interno da residência ${building.id}.`);
          }
          return {
            id: building.id,
            ownerId: building.ownerId,
            cityId: building.cityId,
            type: building.type,
            x: building.x,
            y: building.y,
            occupants: building.occupants,
            availableWorkers: fixedResidentWorkplaceIds.has(building.id)
              ? 0
              : activeResidentsByResidence.get(building.id) ?? 0,
            ownerPatrimony: getPlayerTotalPatrimony(ownerPatrimonies, building.ownerId),
            wellbeing: building.wellbeing,
            internalAppeal: appeal.internalAppeal,
            technique: getWorkerTechnique(building.wellbeing),
            qualification: activeQualificationByResidence.get(building.id) ?? 0,
          };
        });
      const workplaces = buildings
        .filter(
          (building) =>
            building.active &&
            building.desiredWorkers > 0 &&
            (getResidenceDefinition(building.type)?.kind !== 'residence' ||
              building.status === 'under_construction'),
        )
        .map((building) => ({
          ...building,
          ...(isSchoolType(building.type)
            ? { minimumWorkerQualification: building.schoolMinimumTeacherQualification ?? 0 }
            : {}),
        }));
      const temporaryEmploymentCandidates: EmploymentResidence[] = [
        ...temporaryWorkerPools.values(),
      ]
        .filter((pool) => pool.eligiblePlayerIds.size > 0)
        .map((pool) => ({
          id: `temporary:${pool.cityId}`,
          cityId: pool.cityId,
          temporaryCityId: pool.cityId,
          temporaryEligiblePlayerIds: pool.eligiblePlayerIds,
          type: 'house_poor1',
          x: 0,
          y: 0,
          occupants: pool.size,
          availableWorkers: pool.size,
          wellbeing: 0,
          internalAppeal: 0,
          technique: pool.technique,
          qualification: pool.qualification,
        }));
      const residencesById = new Map(residences.map((residence) => [residence.id, residence]));
      const extraordinaryEmploymentResidences = extraordinaryWorkers.flatMap((worker) => {
        const home = residencesById.get(worker.residence_id);
        return home && !fixedResidentWorkplaceIds.has(home.id)
          ? [{
              ...home,
              id: `${home.id}:${worker.id}`,
              assignmentResidenceId: home.id,
              workerId: worker.id,
              occupants: 1,
              availableWorkers: 1,
              qualification: worker.qualification,
            }]
          : [];
      });
      const {
        individualAssignments: extraordinaryAssignments,
        temporaryAssignments,
        aggregateAssignments: ordinaryAssignments,
      } = allocateWorkersWithTemporaryCandidates(
        residences,
        workplaces,
        extraordinaryEmploymentResidences,
        temporaryEmploymentCandidates,
      );
      const fixedAssignments: JobAssignment[] = completedResidences.flatMap((building) => {
        if (!building.active) return [];
        if (!fixedResidentWorkplaceIds.has(building.id)) return [];
        const count = activeResidentsByResidence.get(building.id) ?? 0;
        return count > 0
          ? [{ workplaceId: building.id, residenceId: building.id, count }]
          : [];
      });
      const firstStageAssignments = [
        ...extraordinaryAssignments,
        ...temporaryAssignments,
        ...ordinaryAssignments,
        ...fixedAssignments,
      ];
      const firstStageWorkersByResidence = new Map<string, number>();
      const firstStageWorkersByWorkplace = new Map<string, number>();
      for (const assignment of firstStageAssignments) {
        firstStageWorkersByWorkplace.set(
          assignment.workplaceId,
          (firstStageWorkersByWorkplace.get(assignment.workplaceId) ?? 0) +
            assignment.count,
        );
        if (assignment.residenceId) {
          firstStageWorkersByResidence.set(
            assignment.residenceId,
            (firstStageWorkersByResidence.get(assignment.residenceId) ?? 0) +
              assignment.count,
          );
        }
      }
      const assignedExtraordinaryIds = new Set(
        extraordinaryAssignments.flatMap((assignment) =>
          'workerId' in assignment && assignment.workerId ? [assignment.workerId] : [],
        ),
      );
      const secondStageResidences = residences
        .map((residence) => ({
          ...residence,
          availableWorkers: Math.max(
            0,
            (residence.availableWorkers ?? residence.occupants) -
              (firstStageWorkersByResidence.get(residence.id) ?? 0),
          ),
        }))
        .filter((residence) => (residence.availableWorkers ?? 0) > 0);
      const secondStageExtraordinaryCandidates = extraordinaryEmploymentResidences.filter(
        (candidate) => !candidate.workerId || !assignedExtraordinaryIds.has(candidate.workerId),
      );
      const secondStageWorkplaces = workplaces.flatMap((workplace) => {
        const vacancies = Math.max(
          0,
          Math.min(
            workplace.desiredWorkers,
            getMaxDesiredWorkers(workplace.type, workplace.status),
          ) - (firstStageWorkersByWorkplace.get(workplace.id) ?? 0),
        );
        return vacancies > 0 ? [{ ...workplace, desiredWorkers: vacancies }] : [];
      });
      const {
        individualAssignments: secondStageExtraordinaryAssignments,
        aggregateAssignments: secondStageOrdinaryAssignments,
      } = allocateWorkersWithIndividualCandidates(
        secondStageResidences,
        secondStageWorkplaces,
        secondStageExtraordinaryCandidates,
        { respectWorkerSearchRadius: false },
      );
      const secondStageAssignments = [
        ...secondStageExtraordinaryAssignments,
        ...secondStageOrdinaryAssignments,
      ];
      const combinedAssignments = new Map<string, JobAssignment>();
      for (const assignment of [
        ...firstStageAssignments,
        ...secondStageAssignments,
      ]) {
        const sourceId = assignment.residenceId ??
          `temporary:${assignment.temporaryCityId}`;
        const key = `${assignment.workplaceId}:${sourceId}`;
        const current = combinedAssignments.get(key);
        combinedAssignments.set(key, {
            ...assignment,
            count: (current?.count ?? 0) + assignment.count,
        });
      }
      const assignments = [...combinedAssignments.values()];
      const totalEmployedByResidence = new Map<string, number>();
      for (const assignment of assignments) {
        if (!assignment.residenceId) continue;
        totalEmployedByResidence.set(
          assignment.residenceId,
          (totalEmployedByResidence.get(assignment.residenceId) ?? 0) +
            assignment.count,
        );
      }
      const secondStageEmployedByResidence = new Map<string, number>();
      for (const assignment of secondStageAssignments) {
        if (!assignment.residenceId) continue;
        secondStageEmployedByResidence.set(
          assignment.residenceId,
          (secondStageEmployedByResidence.get(assignment.residenceId) ?? 0) +
            assignment.count,
        );
      }
      const wellbeingPenalties = [...secondStageEmployedByResidence].flatMap(
        ([residenceId, secondStageWorkers]) => {
          const penalty = getSecondStageEmploymentWellbeingPenalty(
            secondStageWorkers,
            totalEmployedByResidence.get(residenceId) ?? 0,
          );
          return penalty > 0 ? [{ residenceId, penalty }] : [];
        },
      );
      if (wellbeingPenalties.length > 0) {
        const { rowCount } = await client.query(
          `UPDATE all_buildings AS residence
           SET wellbeing = GREATEST(0, residence.wellbeing - penalties.amount)
           FROM UNNEST($1::uuid[], $2::float8[]) AS penalties(residence_id, amount)
           WHERE residence.id = penalties.residence_id`,
          [
            wellbeingPenalties.map(({ residenceId }) => residenceId),
            wellbeingPenalties.map(({ penalty }) => penalty),
          ],
        );
        if (rowCount && rowCount > 0) changed = true;
      }
      const extraordinaryWorkplaceById = new Map<string, string>();
      for (const worker of extraordinaryWorkers) {
        if (fixedResidentWorkplaceIds.has(worker.residence_id)) {
          extraordinaryWorkplaceById.set(worker.id, worker.residence_id);
        }
      }
      for (const assignment of [
        ...extraordinaryAssignments,
        ...secondStageExtraordinaryAssignments,
      ]) {
        if ('workerId' in assignment && assignment.workerId) {
          extraordinaryWorkplaceById.set(assignment.workerId, assignment.workplaceId);
        }
      }
      const { rowCount: clearedExtraordinaryWorkplaces } = await client.query(
        `UPDATE extraordinary_residents
         SET workplace_id = NULL
         WHERE workplace_id IS NOT NULL`,
      );
      if ((clearedExtraordinaryWorkplaces ?? 0) > 0) changed = true;
      if (extraordinaryWorkplaceById.size > 0) {
        const { rowCount } = await client.query(
            `UPDATE extraordinary_residents AS person
             SET workplace_id = assignments.workplace_id
             FROM UNNEST($1::uuid[], $2::uuid[])
               AS assignments(person_id, workplace_id)
             WHERE person.id = assignments.person_id`,
            [
              [...extraordinaryWorkplaceById.keys()],
              [...extraordinaryWorkplaceById.values()],
            ],
        );
        if ((rowCount ?? 0) > 0) changed = true;
      }
      await client.query('DELETE FROM job_assignments');
      if (assignments.length > 0) {
        await client.query(
          `INSERT INTO job_assignments
             (workplace_id, residence_id, temporary_city_id, count,
              temporary_worker_technique, temporary_worker_qualification)
           SELECT batch.workplace_id, batch.residence_id, batch.temporary_city_id,
                  batch.count, batch.temporary_worker_technique,
                  batch.temporary_worker_qualification
           FROM UNNEST(
             $1::uuid[], $2::uuid[], $3::uuid[], $4::integer[],
             $5::float8[], $6::float8[]
           ) AS batch(workplace_id, residence_id, temporary_city_id, count,
                      temporary_worker_technique, temporary_worker_qualification)`,
          [
            assignments.map((assignment) => assignment.workplaceId),
            assignments.map((assignment) => assignment.residenceId),
            assignments.map((assignment) =>
              assignment.residenceId === null ? assignment.temporaryCityId : null),
            assignments.map((assignment) => assignment.count),
            assignments.map((assignment) =>
              assignment.residenceId === null
                ? assignment.temporaryWorkerTechnique
                : null),
            assignments.map((assignment) =>
              assignment.residenceId === null
                ? assignment.temporaryWorkerQualification
                : null),
          ],
        );
      }
      const techniquesByWorkplace = new Map<string, { technique: number; count: number }[]>();
      const residenceTechniqueById = new Map(residences.map((residence) => [
        residence.id,
        residence.technique,
      ]));
      for (const assignment of assignments) {
        const technique = assignment.residenceId === null
          ? assignment.temporaryWorkerTechnique
          : residenceTechniqueById.get(assignment.residenceId);
        if (technique === undefined) {
          throw new Error(
            assignment.residenceId === null
              ? `Não foi possível calcular a técnica do pool temporário ${assignment.temporaryCityId}.`
              : `Não foi possível calcular a técnica da residência ${assignment.residenceId}.`,
          );
        }
        const workers = techniquesByWorkplace.get(assignment.workplaceId) ?? [];
        workers.push({ technique, count: assignment.count });
        techniquesByWorkplace.set(assignment.workplaceId, workers);
      }
      const techniqueWageUpdates = buildings.flatMap((building) => {
        if (!building.wageByTechnique) return [];
        const row = rowsById.get(building.id);
        if (!row) throw new Error(`Não foi possível carregar a construção ${building.id}.`);
        const technique =
          getAverageWorkerTechnique(techniquesByWorkplace.get(building.id) ?? []) ??
          getWorkerTechnique(wellbeingByCity.get(building.cityId) ?? 0);
        return [{
          id: building.id,
          wage: getTechniqueAdjustedWage(
            building.wagePerTechniqueRate,
            technique,
            row.city_minimum_wage,
          ),
        }];
      });
      if (techniqueWageUpdates.length > 0) {
        const { rowCount } = await client.query(
          `UPDATE all_buildings building
           SET wage = updates.wage
           FROM UNNEST($1::uuid[], $2::numeric[]) AS updates(id, wage)
           WHERE building.id = updates.id
             AND building.wage IS DISTINCT FROM updates.wage`,
          [
            techniqueWageUpdates.map((update) => update.id),
            techniqueWageUpdates.map((update) => update.wage),
          ],
        );
        if (rowCount && rowCount > 0) changed = true;
        const wageById = new Map(techniqueWageUpdates.map((update) => [update.id, update.wage]));
        for (const building of buildings) {
          const wage = wageById.get(building.id);
          if (wage !== undefined) building.wage = wage;
        }
      }
      await client.query('UPDATE world_state SET last_job_allocation_day = $1 WHERE id = 1', [state.day]);
      changed = true;
        },
        lockWaitMs,
        false,
        3,
      );
    }

    // Às 03:00 e 15:00 os armazéns compram de armazéns de outros donos em até 60 tiles.
    if (tradeSlot && (state.last_trade === null || state.last_trade < tradeSlot)) {
      const { rows: warehouseRows } = await client.query<WarehouseTradeBuildingRow>(
        `SELECT b.id, b.created_by, account.mayor_user_id AS municipality_mayor_id,
                b.building_type, b.tile_x, b.tile_y, b.work_hours_per_day,
                COALESCE((SELECT SUM(count) FROM job_assignments j WHERE j.workplace_id = b.id), 0)::int AS workers
         FROM all_buildings b
         LEFT JOIN municipality_accounts account ON account.account_id = b.created_by
         WHERE b.building_type IN ('warehouse', 'silo') AND b.status = 'completed'
           AND b.active = TRUE`,
      );
      const averageTechniques = await loadAverageWorkerTechniques(
        client,
        warehouseRows.map((row) => row.id),
      );
      const { rows: stockRows } = await client.query<WarehouseTradeStockRow>(
        `SELECT stock.building_id, stock.product_id,
                GREATEST(stock.quantity - COALESCE(reserved.quantity, 0), 0)::int AS quantity
         FROM warehouse_stock stock
         LEFT JOIN LATERAL (
           SELECT COALESCE(SUM(reservation.quantity), 0)::int AS quantity
           FROM export_import_offer_reservations reservation
           JOIN export_import_offers offer
             ON offer.id = reservation.offer_id
            AND offer.status = 'open' AND offer.remaining_quantity > 0
           WHERE reservation.source_building_id = stock.building_id
             AND offer.product_id = stock.product_id
         ) reserved ON TRUE`,
      );
      const { rows: extensionStockRows } = await client.query<WarehouseTradeExtensionStockRow>(
        `SELECT link.warehouse_id, galpao.id AS building_id,
                galpao.tile_x, galpao.tile_y, stock.product_id,
                GREATEST(stock.quantity - COALESCE(reserved.quantity, 0), 0)::int AS quantity
         FROM building_warehouse_links link
         JOIN all_buildings galpao ON galpao.id = link.building_id
         JOIN all_buildings warehouse ON warehouse.id = link.warehouse_id
         JOIN building_input_stock stock ON stock.building_id = galpao.id
         LEFT JOIN LATERAL (
           SELECT COALESCE(SUM(reservation.quantity), 0)::int AS quantity
           FROM export_import_offer_reservations reservation
           JOIN export_import_offers offer
             ON offer.id = reservation.offer_id
            AND offer.status = 'open' AND offer.remaining_quantity > 0
           WHERE reservation.source_building_id = galpao.id
             AND offer.product_id = stock.product_id
         ) reserved ON TRUE
         WHERE galpao.building_type = 'galpao'
           AND galpao.status = 'completed'
           AND warehouse.building_type = 'warehouse'
           AND warehouse.status = 'completed'
           AND warehouse.created_by = galpao.created_by`,
      );
      const { rows: settingRows } = await client.query<WarehouseTradeSettingRow>(
        'SELECT building_id, product_id, minimum_stock, maximum_stock, price, mode FROM warehouse_product_settings',
      );
      const workPointsSpentByWarehouse = await loadWarehouseDemandByDay(
        client,
        warehouseRows.map((row) => row.id),
        state.day,
      );
      const tradeWarehouses = mapWarehouseTradeWarehouses(
        warehouseRows,
        stockRows,
        settingRows,
        averageTechniques,
        workPointsSpentByWarehouse,
        extensionStockRows,
      );
      const ownerOf = new Map(warehouseRows.map((row) => [row.id, row.created_by]));
      const trades = planWarehouseTrades(tradeWarehouses);
      await applyWarehouseTrades(client, trades, ownerOf, state.day);
      if (trades.length > 0) changed = true;
      await client.query('UPDATE world_state SET last_warehouse_trade_slot = $1 WHERE id = 1', [tradeSlot]);
      productCostUpdateDue = true;
    }

    if (productCostUpdateDue) {
      await client.query('SAVEPOINT product_cost_estimates');
      try {
        await recordProductCostEstimates(client, state.day, openingStocks);
        await client.query('RELEASE SAVEPOINT product_cost_estimates');
      } catch (costError) {
        await client.query('ROLLBACK TO SAVEPOINT product_cost_estimates');
        await client.query('RELEASE SAVEPOINT product_cost_estimates');
        console.error(`Falha ao atualizar custos estimados dos produtos (${state.day}):`, costError);
      }
    }

    await client.query('COMMIT');
    return changed;
  } catch (error) {
    await client.query('ROLLBACK').catch((rollbackError: unknown) => {
      console.error('Não foi possível reverter o emprego diário:', rollbackError);
    });
    throw error;
  } finally {
    client.release();
  }
}

let annualTaxProcessedYear: number | null = null;
let annualTaxRetryAfter = 0;
let dynamicPricingRetryAfter = 0;
let dynamicPricingProcessedDay: string | null = null;
let residentQualificationProcessedYear: number | null = null;
let residentQualificationRetryAfter = 0;
let roadConnectivityProcessedYear: number | null = null;
let roadConnectivityRetryAfter = 0;

async function settleResidentQualificationsThroughYear(
  currentYear: number,
): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
    const { rows } = await client.query<{
      last_resident_qualification_year: number | null;
      day: string;
    }>(
      `SELECT last_resident_qualification_year,
              to_char(world_time AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day
       FROM world_state
       WHERE id = 1
       FOR UPDATE`,
    );
    const state = rows[0];
    if (!state) throw new Error('O estado do relógio global não foi encontrado.');
    if (state.last_resident_qualification_year === null) {
      await client.query(
        'UPDATE world_state SET last_resident_qualification_year = $1 WHERE id = 1',
        [currentYear],
      );
      await client.query('COMMIT');
      return false;
    }
    if (currentYear <= state.last_resident_qualification_year) {
      await client.query('COMMIT');
      return false;
    }

    for (
      let year = state.last_resident_qualification_year + 1;
      year <= currentYear;
      year += 1
    ) {
      const { rows: lawRows } = await client.query<{
        id: string;
        municipal_laws: unknown;
      }>('SELECT id, municipal_laws FROM city_assemblies');
      const studyPromotionRateByCity = new Map<string, number>();
      for (const lawRow of lawRows) {
        const laws = parseMunicipalLaws(lawRow.municipal_laws, demandBasicByProduct);
        if (!laws) {
          throw new Error(`As leis municipais de ${lawRow.id} são inválidas durante a transição anual.`);
        }
        studyPromotionRateByCity.set(
          lawRow.id,
          laws.studyIncentive.active
            ? getMunicipalStudyPromotionRate(laws.studyIncentive.level)
            : 0.09,
        );
      }
      await transitionResidentPopulationForYear(client, studyPromotionRateByCity);
      await client.query(
        'UPDATE world_state SET last_resident_qualification_year = $1 WHERE id = 1',
        [year],
      );
    }
    await applyResidenceRelocations(
      client,
      state.day,
      emptyPerformanceCounts(),
      undefined,
      true,
    );
    await client.query('COMMIT');
    return true;
  } catch (error) {
    await client.query('ROLLBACK').catch((rollbackError: unknown) => {
      console.error('Não foi possível reverter a transição anual de qualificação:', rollbackError);
    });
    throw error;
  } finally {
    client.release();
  }
}

async function checkRoadConnectivityThroughYear(currentYear: number): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
    const { rows: stateRows } = await client.query<{
      last_road_connectivity_year: number | null;
    }>(
      `SELECT last_road_connectivity_year
       FROM world_state
       WHERE id = 1
       FOR UPDATE`,
    );
    const state = stateRows[0];
    if (!state) throw new Error('O estado do relógio global não foi encontrado.');
    if (
      state.last_road_connectivity_year !== null &&
      currentYear <= state.last_road_connectivity_year
    ) {
      await client.query('COMMIT');
      return false;
    }

    const { rows: cities } = await client.query<{
      id: string;
      center_x: number;
      center_y: number;
    }>('SELECT id, center_x, center_y FROM city_assemblies');
    const { rows: roads } = await client.query<{
      x: number;
      y: number;
      city_id: string;
    }>('SELECT tile_x AS x, tile_y AS y, city_id FROM road_tiles');
    const { rows: buildings } = await client.query<{
      id: string;
      building_type: ResidenceType;
      tile_x: number;
      tile_y: number;
      city_id: string;
      active: boolean;
      desired_workers: number;
    }>(
      `SELECT id, building_type, tile_x, tile_y, city_id, active, desired_workers
       FROM all_buildings`,
    );
    const connectedBuildingIds = getRoadConnectedBuildingIds(
      cities.map(({ id, center_x, center_y }) => ({
        id,
        centerX: center_x,
        centerY: center_y,
      })),
      roads.map(({ x, y, city_id }) => ({ x, y, cityId: city_id })),
      buildings.map(({ id, building_type, tile_x, tile_y, city_id }) => ({
        id,
        type: building_type,
        x: tile_x,
        y: tile_y,
        cityId: city_id,
      })),
    );
    const disconnectedBuildingIds = buildings
      .filter((building) => !connectedBuildingIds.has(building.id))
      .map((building) => building.id);
    const { rowCount: updatedBuildings } = await client.query(
      `UPDATE all_buildings AS building
       SET road_connected = status.road_connected,
           active = CASE WHEN status.road_connected THEN building.active ELSE FALSE END,
           desired_workers = CASE
             WHEN status.road_connected THEN building.desired_workers
             ELSE 0
           END
       FROM UNNEST($1::uuid[], $2::boolean[]) AS status(id, road_connected)
       WHERE building.id = status.id
         AND (
           building.road_connected IS DISTINCT FROM status.road_connected
           OR (
             NOT status.road_connected
             AND (building.active OR building.desired_workers <> 0)
           )
         )`,
      [
        buildings.map((building) => building.id),
        buildings.map((building) => connectedBuildingIds.has(building.id)),
      ],
    );
    let removedAssignments = 0;
    if (disconnectedBuildingIds.length > 0) {
      const { rowCount } = await client.query(
        'DELETE FROM job_assignments WHERE workplace_id = ANY($1::uuid[])',
        [disconnectedBuildingIds],
      );
      removedAssignments = rowCount ?? 0;
    }
    await client.query(
      'UPDATE world_state SET last_road_connectivity_year = $1 WHERE id = 1',
      [currentYear],
    );
    await client.query('COMMIT');
    if (disconnectedBuildingIds.length > 0) {
      console.info(
        `Checagem de estradas de ${currentYear}: ${disconnectedBuildingIds.length} construção(ões) sem conexão válida.`,
      );
    }
    return (updatedBuildings ?? 0) > 0 || removedAssignments > 0;
  } catch (error) {
    await client.query('ROLLBACK').catch((rollbackError: unknown) => {
      console.error('Não foi possível reverter a checagem anual de estradas:', rollbackError);
    });
    throw error;
  } finally {
    client.release();
  }
}

async function runDynamicShopPricing(): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const lockStartedAt = performance.now();
    await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
    const lockWaitMs = performance.now() - lockStartedAt;
    const { rows: stateRows } = await client.query<{
      day: string;
      hour: number;
      minute: number;
      last_dynamic_pricing_day: string | null;
    }>(
      `SELECT to_char(world_time AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
              EXTRACT(HOUR FROM world_time AT TIME ZONE 'UTC')::int AS hour,
              EXTRACT(MINUTE FROM world_time AT TIME ZONE 'UTC')::int AS minute,
              to_char(last_dynamic_pricing_day, 'YYYY-MM-DD') AS last_dynamic_pricing_day
       FROM world_state WHERE id = 1 FOR UPDATE`,
    );
    const state = stateRows[0];
    if (!state) throw new Error('O relógio global não está inicializado.');
    if (
      !isPastDynamicPricingTime(state.hour, state.minute) ||
      (state.last_dynamic_pricing_day !== null &&
        state.last_dynamic_pricing_day >= state.day)
    ) {
      await client.query('COMMIT');
      return false;
    }

    const counts = emptyPerformanceCounts();
    const changed = await measurePerformanceStage(
      'otimização de preço',
      '23:30',
      state.day,
      randomUUID(),
      counts,
      async () => {
        type DynamicShop = {
          id: string;
          city_id: string;
          created_by: string;
          building_type: ResidenceType;
          dynamic_price_enabled: boolean;
          dynamic_availability_enabled: boolean;
        };
        const { rows: dynamicShops } = await client.query<DynamicShop>(
          `SELECT id, city_id, created_by, building_type,
                  dynamic_price_enabled, dynamic_availability_enabled
           FROM all_buildings
           WHERE active = TRUE
             AND status = 'completed'
             AND (dynamic_price_enabled = TRUE OR dynamic_availability_enabled = TRUE)`,
        );
        counts.shops = dynamicShops.length;
        const dynamicShopById = new Map(dynamicShops.map((shop) => [shop.id, shop]));
        const productByShopId = new Map(
          dynamicShops.map((shop) => {
            const productId = getResidenceDefinition(shop.building_type)?.stockProductId;
            if (!productId) {
              throw new Error(`A loja ${shop.id} não tem produto para precificação dinâmica.`);
            }
            return [shop.id, productId];
          }),
        );
        let updates: { id: string; price: number }[] = [];
        if (dynamicShops.length > 0) {
          const profitOptimizedShops = dynamicShops.filter((shop) => shop.dynamic_price_enabled);
          let unitCostByOwnerProduct = new Map<string, number>();
          if (profitOptimizedShops.length > 0) {
            const { rows: unitCostRows } = await client.query<{
              user_id: string;
              product_id: string;
              unit_cost: number;
            }>(
              `SELECT user_id, product_id, unit_cost::float8 AS unit_cost
               FROM player_product_costs
               WHERE user_id = ANY($1::text[]) AND product_id = ANY($2::text[])`,
              [
                [...new Set(profitOptimizedShops.map((shop) => shop.created_by))],
                [...new Set(
                  profitOptimizedShops.flatMap((shop) => {
                    const productId = productByShopId.get(shop.id);
                    return productId ? [productId] : [];
                  }),
                )],
              ],
            );
            unitCostByOwnerProduct = new Map(
              unitCostRows.map((row) => [`${row.user_id}\u0000${row.product_id}`, row.unit_cost]),
            );
          }
          const dynamicShopIdsByCity = new Map<string, Set<string>>();
          for (const shop of dynamicShops) {
            const cityShopIds = dynamicShopIdsByCity.get(shop.city_id) ?? new Set<string>();
            cityShopIds.add(shop.id);
            dynamicShopIdsByCity.set(shop.city_id, cityShopIds);
          }

          for (const [cityId, targetShopIds] of dynamicShopIdsByCity) {
            const { rows: buildingRows } = await client.query<{
              id: string;
              created_by: string;
              city_id: string;
              building_type: ResidenceType;
              tile_x: number;
              tile_y: number;
              status: ResidentialBuilding['status'];
              price: number;
              stock: number;
              wage: number;
              work_hours_per_day: number;
              occupants: number;
              wellbeing: number;
            }>(
              `SELECT id, created_by, city_id, building_type, tile_x, tile_y,
                      status, price::float8 AS price, stock, wage::float8 AS wage,
                      work_hours_per_day, occupants, wellbeing::float8 AS wellbeing
               FROM all_buildings
               WHERE city_id = $1 AND active = TRUE`,
              [cityId],
            );
            const { rows: assignments } = await client.query<{
              workplace_id: string;
              residence_id: string | null;
              temporary_city_id: string | null;
              count: number;
              residence_wellbeing: number | null;
              temporary_worker_technique: number | null;
            }>(
              `SELECT assignments.workplace_id, assignments.residence_id,
                      assignments.temporary_city_id, assignments.count,
                      residence.wellbeing::float8 AS residence_wellbeing,
                      assignments.temporary_worker_technique::float8
                        AS temporary_worker_technique
               FROM job_assignments assignments
               JOIN all_buildings workplace ON workplace.id = assignments.workplace_id
               LEFT JOIN all_buildings residence ON residence.id = assignments.residence_id
               WHERE workplace.city_id = $1
                 AND (residence.city_id = $1 OR assignments.temporary_city_id = $1)`,
              [cityId],
            );
            const completedResidences = buildingRows.filter(
              (building) =>
                building.status === 'completed' &&
                getResidenceDefinition(building.building_type)?.kind === 'residence',
            );
            const incomeByResidence = getAverageIncomes(
              completedResidences.map((residence) => ({ id: residence.id })),
              new Map(buildingRows.map((building) => [building.id, building.wage])),
              assignments.flatMap((assignment) =>
                assignment.residence_id === null
                  ? []
                  : [{
                      workplaceId: assignment.workplace_id,
                      residenceId: assignment.residence_id,
                      count: assignment.count,
                    }],
              ),
            );
            const averageTechniques = mapAverageWorkerTechniques(assignments);
            const workersByWorkplace = new Map<string, number>();
            const consumersByResidence = new Map<string, number>();
            for (const assignment of assignments) {
              workersByWorkplace.set(
                assignment.workplace_id,
                (workersByWorkplace.get(assignment.workplace_id) ?? 0) + assignment.count,
              );
              if (assignment.residence_id === null) continue;
              consumersByResidence.set(
                assignment.residence_id,
                (consumersByResidence.get(assignment.residence_id) ?? 0) + assignment.count,
              );
            }
            const shopRows = buildingRows.filter(
              (building) =>
                building.status === 'completed' &&
                getResidenceDefinition(building.building_type)?.kind === 'shop',
            );
            const shops: SalesShop[] = shopRows.flatMap((building) => {
              const definition = getResidenceDefinition(building.building_type);
              if (!definition?.stockProductId) return [];
              const workers = workersByWorkplace.get(building.id) ?? 0;
              return [{
                id: building.id,
                ownerId: building.created_by,
                cityId: building.city_id,
                productId: definition.stockProductId,
                type: building.building_type,
                x: building.tile_x,
                y: building.tile_y,
                price: building.price,
                stock: building.stock,
                capacity: getShopSalesCapacity(
                  building.building_type,
                  workers * getDailyWorkPoints(
                    building.work_hours_per_day,
                    RESIDENCE_STATS.health,
                    averageTechniques.get(building.id) ?? 10,
                  ),
                  workers,
                ),
              }];
            });
            const residences: CompetitionResidence[] = completedResidences.map((building) => ({
              id: building.id,
              ownerId: building.created_by,
              cityId: building.city_id,
              type: building.building_type,
              x: building.tile_x,
              y: building.tile_y,
              consumers: consumersByResidence.get(building.id) ?? 0,
              averageIncome: incomeByResidence.get(building.id) ?? 0,
            }));
            const shopTypes = [...new Set(shopRows.map((shop) => shop.building_type))];
            const { rows: monthlySalesRows } = shopTypes.length > 0
              ? await client.query<{
                  building_type: ResidenceType;
                  units_sold: number;
                  sale_price: number;
                }>(
                  `SELECT shop.building_type, history.units_sold,
                          history.sale_price::float8 AS sale_price
                   FROM commerce_history history
                   JOIN all_buildings shop ON shop.id = history.building_id
                   WHERE shop.city_id = $1
                     AND history.day >= ($2::date + 1 - $4::integer)
                     AND history.day < ($2::date + 1)
                     AND shop.status = 'completed'
                     AND shop.building_type = ANY($3::text[])`,
                  [
                    cityId,
                    state.day,
                    shopTypes,
                    GAME_RULES.consumption.averagePriceWindowDays,
                  ],
                )
              : { rows: [] };
            const monthlySales: CityProductSale[] = monthlySalesRows.flatMap((sale) => {
              const productId = getResidenceDefinition(sale.building_type)?.stockProductId;
              return productId
                ? [{
                    cityId,
                    productId,
                    unitsSold: sale.units_sold,
                    price: sale.sale_price,
                  }]
                : [];
            });
            const averagePrices = getCityProductAveragePrices(shops, monthlySales);
            const shopsById = new Map(shops.map((shop) => [shop.id, shop]));
            for (const shopId of targetShopIds) {
              const targetShop = shopsById.get(shopId);
              const source = dynamicShopById.get(shopId);
              if (!targetShop || !source) continue;
              const productId = productByShopId.get(shopId);
              if (!productId) {
                throw new Error(`O produto da loja ${shopId} não está disponível.`);
              }
              let nextPrice: number;
              if (source.dynamic_price_enabled) {
                const unitCost = unitCostByOwnerProduct.get(
                  `${source.created_by}\u0000${productId}`,
                );
                if (unitCost === undefined) {
                  console.warn(
                    `O preço dinâmico da loja ${shopId} não foi atualizado: custo estimado indisponível.`,
                  );
                  continue;
                }
                nextPrice = estimateShopDynamicPrice(
                  shopId,
                  unitCost,
                  shops,
                  residences,
                  demandBasicByProduct,
                  averagePrices,
                  monthlySales,
                );
              } else {
                nextPrice = estimateShopAvailabilityPrice(
                  shopId,
                  shops,
                  residences,
                  demandBasicByProduct,
                  averagePrices,
                  monthlySales,
                );
              }
              if (nextPrice !== targetShop.price) updates.push({ id: shopId, price: nextPrice });
            }
          }
        }

        if (updates.length > 0) {
          await client.query(
            `UPDATE all_buildings AS building
             SET price = updates.price
             FROM UNNEST($1::uuid[], $2::numeric[]) AS updates(id, price)
             WHERE building.id = updates.id`,
            [updates.map((update) => update.id), updates.map((update) => update.price)],
          );
        }
        await client.query(
          'UPDATE world_state SET last_dynamic_pricing_day = $1::date WHERE id = 1',
          [state.day],
        );
        return updates.length > 0;
      },
      lockWaitMs,
    );
    await client.query('COMMIT');
    return changed;
  } catch (error) {
    await client.query('ROLLBACK').catch((rollbackError: unknown) => {
      console.error('Não foi possível reverter a otimização de preço:', rollbackError);
    });
    throw error;
  } finally {
    client.release();
  }
}

async function advanceClock() {
  const { rows: clockRows } = await pool.query<{
    day: string;
    hour: number;
    minute: number;
    world_time: Date;
    last_construction_work_period: Date | null;
  }>(
    `UPDATE world_state
     SET world_time = world_time
           + GREATEST(0, EXTRACT(EPOCH FROM (clock_timestamp() - last_real_at)))
             * time_scale * INTERVAL '1 second',
         last_real_at = clock_timestamp()
     WHERE id = 1
     RETURNING to_char(world_time AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
               EXTRACT(HOUR FROM world_time AT TIME ZONE 'UTC')::int AS hour,
               EXTRACT(MINUTE FROM world_time AT TIME ZONE 'UTC')::int AS minute,
               world_time, last_construction_work_period`,
  );
  const clock = clockRows[0];
  if (!clock) throw new Error('O relógio global ainda não foi inicializado.');
  const currentYear = Number(clock.day.slice(0, 4));
  let residentQualificationChanged = false;
  let roadConnectivityChanged = false;
  if (
    (mayoralElectionProcessedYear === null || currentYear > mayoralElectionProcessedYear) &&
    Date.now() >= mayoralElectionRetryAfter
  ) {
    try {
      await advanceMunicipalMandatesThroughCurrentYear();
      mayoralElectionRetryAfter = 0;
    } catch (error) {
      mayoralElectionRetryAfter = Date.now() + 60_000;
      console.error(`Não foi possível processar as eleições municipais de ${currentYear}:`, error);
    }
  }
  if (
    (residentQualificationProcessedYear === null ||
      currentYear > residentQualificationProcessedYear) &&
    Date.now() >= residentQualificationRetryAfter
  ) {
    try {
      residentQualificationChanged =
        await settleResidentQualificationsThroughYear(currentYear);
      residentQualificationProcessedYear = currentYear;
      residentQualificationRetryAfter = 0;
    } catch (error) {
      residentQualificationRetryAfter = Date.now() + 60_000;
      console.error(
        `Não foi possível processar as qualificações dos moradores de ${currentYear}:`,
        error,
      );
    }
  }
  if (
    (roadConnectivityProcessedYear === null || currentYear > roadConnectivityProcessedYear) &&
    Date.now() >= roadConnectivityRetryAfter
  ) {
    try {
      roadConnectivityChanged = await checkRoadConnectivityThroughYear(currentYear);
      roadConnectivityProcessedYear = currentYear;
      roadConnectivityRetryAfter = 0;
    } catch (error) {
      roadConnectivityRetryAfter = Date.now() + 60_000;
      console.error(`Não foi possível validar as estradas da cidade em ${currentYear}:`, error);
    }
  }
  if (
    (annualTaxProcessedYear === null || currentYear > annualTaxProcessedYear) &&
    Date.now() >= annualTaxRetryAfter
  ) {
    try {
      await settleAnnualTaxesThroughYear(currentYear);
      annualTaxProcessedYear = currentYear;
      annualTaxRetryAfter = 0;
    } catch (error) {
      annualTaxRetryAfter = Date.now() + 60_000;
      console.error(`Não foi possível aplicar os impostos anuais de ${currentYear}:`, error);
    }
  }
  let dynamicPricingChanged = false;
  if (
    isPastDynamicPricingTime(clock.hour, clock.minute) &&
    dynamicPricingProcessedDay !== clock.day &&
    Date.now() >= dynamicPricingRetryAfter
  ) {
    try {
      dynamicPricingChanged = await runDynamicShopPricing();
      dynamicPricingProcessedDay = clock.day;
      dynamicPricingRetryAfter = 0;
    } catch (error) {
      dynamicPricingRetryAfter = Date.now() + 60_000;
      console.error('Não foi possível otimizar os preços às 23:30:', error);
    }
  }
  const employmentChanged = await runDailyEmployment();
  const latestConstructionPeriod = Math.floor(
    clock.world_time.getTime() / (CONSTRUCTION_WORK_PERIOD_HOURS * 60 * 60 * 1000),
  ) * CONSTRUCTION_WORK_PERIOD_HOURS * 60 * 60 * 1000;
  const constructionPeriodChanged =
    (clock.last_construction_work_period === null ||
      clock.last_construction_work_period.getTime() < latestConstructionPeriod) &&
    await runConstructionWorkPeriod();
  const immigrationChanged = await runDailyImmigration();
  const populationChanged = await runMonthlyPopulationChange();
  const residenceRelocationChanged = await runMonthlyResidenceRelocation();
  if (
    immigrationChanged ||
    dynamicPricingChanged ||
    employmentChanged ||
    constructionPeriodChanged ||
    residenceRelocationChanged ||
    populationChanged ||
    residentQualificationChanged ||
    roadConnectivityChanged
  ) {
    const publicationCounts = emptyPerformanceCounts();
    await measurePerformanceStage(
      'publicação de cidades e snapshot',
      clock.hour >= 12 ? '12:00' : '00:00',
      clock.day,
      randomUUID(),
      publicationCounts,
      async () => {
        let succeeded = true;
        const counts = await publishCities().catch((error: unknown) => {
          console.error('A atualização diária foi aplicada, mas a atualização do mundo falhou:', error);
          succeeded = false;
          return null;
        });
        if (counts) Object.assign(publicationCounts, counts);
        await publishDailyFullWorldStateIfDue().catch((error: unknown) => {
          console.error('Não foi possível forçar a sincronização diária do mundo:', error);
          succeeded = false;
        });
        await publishSnapshot();
        return succeeded;
      },
      0,
      true,
    );
  } else {
    await publishDailyFullWorldStateIfDue().catch((error: unknown) => {
      console.error('Não foi possível forçar a sincronização diária do mundo:', error);
    });
    await publishSnapshot();
  }
}

function getAuthConfig(baseURL: string): AuthConfig {
  return {
    jwks: createRemoteJWKSet(new URL('/api/auth/jwks', `http://127.0.0.1:${PORT}`)),
    issuer: baseURL,
  };
}

async function verifyAccessToken(token: string, auth: AuthConfig): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, auth.jwks, { issuer: auth.issuer });
    return typeof payload.sub === 'string' && payload.sub.length > 0 ? payload.sub : null;
  } catch (error) {
    if (
      error instanceof joseErrors.JWTClaimValidationFailed ||
      error instanceof joseErrors.JWTExpired ||
      error instanceof joseErrors.JWTInvalid ||
      error instanceof joseErrors.JWSInvalid ||
      error instanceof joseErrors.JWSSignatureVerificationFailed ||
      error instanceof joseErrors.JWKSNoMatchingKey ||
      error instanceof joseErrors.JOSEAlgNotAllowed
    ) {
      return null;
    }
    throw error;
  }
}

function requireAuthentication(auth: AuthConfig): RequestHandler {
  return (request, response, next) => {
    const token = request.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!token) {
      response.status(401).json({ error: 'unauthorized' });
      return;
    }

    void (async () => {
      const userId = await verifyAccessToken(token, auth);
      if (!userId) {
        response.status(401).json({ error: 'unauthorized' });
        return;
      }
      authenticatedActorIds.set(request, userId);
      const municipalityCityId = request.get('x-active-municipality')?.trim();
      if (municipalityCityId) {
        if (
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
            municipalityCityId,
          )
        ) {
          response.status(400).json({ error: 'invalid_municipality_context' });
          return;
        }
        const accountId = await getMunicipalityAccountForMayor(municipalityCityId, userId);
        if (!accountId) {
          response.status(403).json({ error: 'mayor_required' });
          return;
        }
        authenticatedMunicipalityCityIds.set(request, municipalityCityId);
        authenticatedUserIds.set(request, accountId);
      } else {
        authenticatedUserIds.set(request, userId);
      }
      next();
    })().catch((error: unknown) => {
      console.error('Não foi possível validar a sessão Better Auth ou a conta municipal:', error);
      response.status(503).json({ error: 'auth_unavailable' });
    });
  };
}

async function getMunicipalityAccountForMayor(
  cityId: string,
  userId: string,
): Promise<string | null> {
  const { rows: worldRows } = await pool.query<{ current_year: number }>(
    `SELECT EXTRACT(YEAR FROM world_time AT TIME ZONE 'UTC')::int AS current_year
     FROM world_state
     WHERE id = 1`,
  );
  const currentYear = worldRows[0]?.current_year;
  if (currentYear === undefined) throw new Error('O relógio global não está inicializado.');
  if (mayoralElectionProcessedYear === null || currentYear > mayoralElectionProcessedYear) {
    await advanceMunicipalMandatesThroughCurrentYear();
  }
  const { rows } = await pool.query<{
    account_id: string;
    mandate_start_year: number;
  }>(
    `SELECT account_id, mandate_start_year
     FROM municipality_accounts
     WHERE city_id = $1 AND mayor_user_id = $2
       AND $3 >= mandate_start_year AND $3 < mandate_start_year + 4`,
    [cityId, userId, currentYear],
  );
  return rows[0]?.account_id ?? null;
}

async function isMasterUser(userId: string): Promise<boolean> {
  if (isMunicipalityAccountId(userId)) return false;

  const masterEmail = process.env.MASTER_EMAIL?.trim().toLowerCase();
  if (!masterEmail) throw new Error('MASTER_EMAIL não foi configurada.');

  const { rows } = await authPool.query<{ is_master: boolean }>(
    `SELECT EXISTS (
       SELECT 1
       FROM "user"
       WHERE id = $1 AND lower(email) = $2
     ) AS is_master`,
    [userId, masterEmail],
  );
  return rows[0]?.is_master === true;
}

function requireMaster(): RequestHandler {
  return (request, response, next) => {
    if (authenticatedMunicipalityCityIds.has(request)) {
      response.status(403).json({ error: 'master_required' });
      return;
    }
    const userId = authenticatedActorIds.get(request);
    if (!userId) {
      response.status(401).json({ error: 'unauthorized' });
      return;
    }

    void isMasterUser(userId)
      .then((isMaster) => {
        if (!isMaster) {
          response.status(403).json({ error: 'master_required' });
          return;
        }
        next();
      })
      .catch((error: unknown) => {
        console.error('Não foi possível verificar a conta master:', error);
        response.status(503).json({ error: 'authorization_unavailable' });
      });
  };
}

function requireCityAdministrator(): RequestHandler {
  return (request, response, next) => {
    const activeCityId = authenticatedMunicipalityCityIds.get(request);
    if (activeCityId) {
      if (activeCityId !== request.params.id) {
        response.status(403).json({ error: 'city_administrator_required' });
        return;
      }
      next();
      return;
    }
    const actorId = authenticatedActorIds.get(request);
    if (!actorId) {
      response.status(401).json({ error: 'unauthorized' });
      return;
    }
    void isMasterUser(actorId)
      .then((isMaster) => {
        if (!isMaster) {
          response.status(403).json({ error: 'city_administrator_required' });
          return;
        }
        next();
      })
      .catch((error: unknown) => {
        console.error('Não foi possível verificar a permissão administrativa da cidade:', error);
        response.status(503).json({ error: 'authorization_unavailable' });
      });
  };
}

function parseCityInput(body: unknown): { name: string; centerX: number; centerY: number } | null {
  if (typeof body !== 'object' || body === null) return null;
  const record = body as Record<string, unknown>;
  const name = typeof record.name === 'string' ? record.name.trim() : '';
  const centerX = record.centerX;
  const centerY = record.centerY;
  if (
    name.length === 0 ||
    name.length > 80 ||
    typeof centerX !== 'number' ||
    !Number.isInteger(centerX) ||
    typeof centerY !== 'number' ||
    !Number.isInteger(centerY) ||
    centerX < 0 ||
    centerY < 0 ||
    centerX >= MAP.width ||
    centerY >= MAP.height
  ) {
    return null;
  }
  return { name, centerX, centerY };
}

function parseCityZones(body: unknown): CityZoneInput[] | null {
  if (typeof body !== 'object' || body === null || !('zones' in body) || !Array.isArray(body.zones)) {
    return null;
  }
  if (body.zones.length > MAX_CITY_ZONES) return null;

  const zones: CityZoneInput[] = [];
  for (const value of body.zones) {
    if (typeof value !== 'object' || value === null) return null;
    const zone = value as Record<string, unknown>;
    if (
      (zone.type !== 'urban' && zone.type !== 'rural') ||
      typeof zone.minX !== 'number' ||
      typeof zone.minY !== 'number' ||
      typeof zone.maxX !== 'number' ||
      typeof zone.maxY !== 'number' ||
      !Number.isInteger(zone.minX) ||
      !Number.isInteger(zone.minY) ||
      !Number.isInteger(zone.maxX) ||
      !Number.isInteger(zone.maxY)
    ) {
      return null;
    }
    zones.push({
      type: zone.type,
      minX: zone.minX,
      minY: zone.minY,
      maxX: zone.maxX,
      maxY: zone.maxY,
    });
  }
  return zones;
}

function parseRoadPath(
  body: unknown,
):
  | { path: RoadPosition[]; error: null }
  | { path: null; error: 'invalid_road' | 'path_too_long' } {
  if (typeof body !== 'object' || body === null || !('path' in body) || !Array.isArray(body.path)) {
    return { path: null, error: 'invalid_road' };
  }
  if (body.path.length === 0) return { path: null, error: 'invalid_road' };
  if (body.path.length > MAX_ROAD_PATH_TILES) {
    return { path: null, error: 'path_too_long' };
  }

  const path: RoadPosition[] = [];
  for (const point of body.path) {
    if (
      typeof point !== 'object' ||
      point === null ||
      !('x' in point) ||
      !('y' in point) ||
      typeof point.x !== 'number' ||
      !Number.isInteger(point.x) ||
      typeof point.y !== 'number' ||
      !Number.isInteger(point.y) ||
      point.x < 0 ||
      point.y < 0 ||
      point.x >= MAP.width ||
      point.y >= MAP.height
    ) {
      return { path: null, error: 'invalid_road' };
    }

    const previous = path[path.length - 1];
    if (
      previous &&
      Math.abs(previous.x - point.x) + Math.abs(previous.y - point.y) !== 1
    ) {
      return { path: null, error: 'invalid_road' };
    }
    path.push({ x: point.x, y: point.y });
  }

  return { path, error: null };
}

interface PlayerOwnedTileUsage {
  total: number;
  byCity: Map<string, number>;
}

async function getPlayerOwnedTileUsage(
  client: PoolClient,
  userId: string,
): Promise<PlayerOwnedTileUsage> {
  const { rows } = await client.query<{ city_id: string; tile_count: string }>(
    `WITH owned_tiles AS (
       SELECT building.city_id, SUM(footprint.tile_count)::int AS tile_count
       FROM all_buildings AS building
       JOIN building_footprint_catalog AS footprint
         ON footprint.building_type = building.building_type
       WHERE building.created_by = $1
       GROUP BY building.city_id
       UNION ALL
       SELECT city_id, COUNT(*)::int AS tile_count
       FROM road_tiles
       WHERE created_by = $1
       GROUP BY city_id
     )
     SELECT city_id, SUM(tile_count)::int AS tile_count
     FROM owned_tiles
     GROUP BY city_id`,
    [userId],
  );
  const byCity = new Map(rows.map((row) => [row.city_id, Number(row.tile_count)]));
  return {
    total: [...byCity.values()].reduce((total, count) => total + count, 0),
    byCity,
  };
}

async function createRoadPath(
  path: RoadPosition[],
  userId: string,
  isMaster: boolean,
  allowedCityId?: string,
): Promise<
  | {
      roads: RoadTile[];
      roadUpdates: CityRoadUpdate[];
      error: null;
      balance: number | null;
      constructionCost: number;
      roadsBuilt: number;
    }
  | {
      roads: null;
      error:
        | RoadPlacementError
        | 'insufficient_road_funds'
        | 'road_cost_exceeds_limit'
        | 'city_tile_limit'
        | 'world_tile_limit'
        | 'wrong_municipality';
    }
> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
    const tileUsage = await getPlayerOwnedTileUsage(client, userId);
    const { rows: countRows } = await client.query<{ road_count: string }>(
      'SELECT COUNT(*)::text AS road_count FROM road_tiles WHERE created_by = $1',
      [userId],
    );
    const ownedRoadCount = Number(countRows[0]?.road_count ?? 0);
    const { rows: cityRows } = await client.query<{
      id: string;
      center_x: number;
      center_y: number;
    }>(`SELECT id, center_x, center_y FROM city_assemblies`);
    const cities = cityRows.map((city) => ({
      id: city.id,
      centerX: city.center_x,
      centerY: city.center_y,
    }));
    const { rows: residentialRows } = await client.query<ResidentialBuildingRow>(
      `SELECT ${ALL_BUILDING_COLUMNS}
       FROM all_buildings`,
    );
    const residentialBuildings = residentialRows.map(mapResidentialBuilding);

    const cityByPosition = new Map<string, (typeof cities)[number]>();
    const touchedCityIds = new Set<string>();
    for (const position of path) {
      const placementError = getRoadPlacementError(
        position,
        cities,
        (x, y) => landTileIds.has(mapGenerator.getTileAt(x, y).tileId),
        residentialBuildings,
      );
      if (placementError) {
        await client.query('ROLLBACK');
        return { roads: null, error: placementError };
      }

      const city = getCityAtPosition(cities, position);
      if (!city) {
        await client.query('ROLLBACK');
        return { roads: null, error: 'outside_municipality' };
      }
      if (allowedCityId && city.id !== allowedCityId) {
        await client.query('ROLLBACK');
        return { roads: null, error: 'wrong_municipality' };
      }
      cityByPosition.set(`${position.x},${position.y}`, city);
      touchedCityIds.add(city.id);
    }

    const { rows: existingRoadRows } = await client.query<{
      tile_x: number;
      tile_y: number;
      city_id: string;
    }>(
      `SELECT tile_x, tile_y, city_id
       FROM road_tiles
       WHERE city_id = ANY($1::uuid[])`,
      [[...touchedCityIds]],
    );
    const existingRoads = existingRoadRows.map((road) => ({
      x: road.tile_x,
      y: road.tile_y,
      cityId: road.city_id,
    }));
    const connectivityError = getRoadConnectivityError(path, cities, existingRoads);
    if (connectivityError) {
      await client.query('ROLLBACK');
      return { roads: null, error: connectivityError };
    }

    let roadsBuilt = 0;
    let constructionCost = 0;
    const createdRoads: RoadTile[] = [];
    const changesByCity = new Map<string, Omit<RoadTileRevisionChange, 'revision'>[]>();
    for (const position of path) {
      const city = cityByPosition.get(`${position.x},${position.y}`);
      if (!city) {
        throw new Error('Uma estrada validada perdeu sua cidade durante a transação.');
      }
      const { rows } = await client.query<{
        tile_x: number;
        tile_y: number;
        city_id: string;
      }>(
        `INSERT INTO road_tiles (tile_x, tile_y, city_id, created_by)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (tile_x, tile_y) DO NOTHING
         RETURNING tile_x, tile_y, city_id`,
        [position.x, position.y, city.id, userId],
      );
      if (rows[0]) {
        const tileLimitError = exceedsOwnedTileLimits({
          cityTiles: tileUsage.byCity.get(city.id) ?? 0,
          playerTiles: tileUsage.total,
          additionalTiles: 1,
        });
        if (tileLimitError) {
          await client.query('ROLLBACK');
          return { roads: null, error: tileLimitError };
        }
        tileUsage.byCity.set(city.id, (tileUsage.byCity.get(city.id) ?? 0) + 1);
        tileUsage.total += 1;
        const road = {
          x: rows[0].tile_x,
          y: rows[0].tile_y,
          cityId: rows[0].city_id,
        };
        createdRoads.push(road);
        const cityChanges = changesByCity.get(city.id) ?? [];
        cityChanges.push({ x: road.x, y: road.y, operation: 'upsert' });
        changesByCity.set(city.id, cityChanges);
        roadsBuilt += 1;
        if (!isMaster) {
          const totalCost = getRoadConstructionCost(ownedRoadCount, roadsBuilt);
          if (totalCost === null) {
            await client.query('ROLLBACK');
            return { roads: null, error: 'road_cost_exceeds_limit' };
          }
          constructionCost = totalCost;
        }
      }
    }

    let balance: number | null = null;
    if (!isMaster) {
      await client.query(
        `INSERT INTO player_wallets (user_id, balance) VALUES ($1, $2)
         ON CONFLICT (user_id) DO NOTHING`,
        [userId, STARTING_BALANCE],
      );
      const { rows: walletRows } = await client.query<{ balance: string }>(
        'SELECT balance::text FROM player_wallets WHERE user_id = $1 FOR UPDATE',
        [userId],
      );
      if (!walletRows[0]) throw new Error('A carteira do jogador não foi encontrada.');
      const walletBalance = Number(walletRows[0].balance);
      if (!Number.isFinite(walletBalance) || walletBalance < constructionCost) {
        await client.query('ROLLBACK');
        return { roads: null, error: 'insufficient_road_funds' };
      }
      balance = walletBalance;
      if (constructionCost > 0) {
        const { rows: updatedWalletRows } = await client.query<{ balance: string }>(
          `UPDATE player_wallets
           SET balance = balance - $2::numeric
           WHERE user_id = $1 AND balance >= $2::numeric
           RETURNING balance::text`,
          [userId, constructionCost],
        );
        if (!updatedWalletRows[0]) {
          await client.query('ROLLBACK');
          return { roads: null, error: 'insufficient_road_funds' };
        }
        balance = Number(updatedWalletRows[0].balance);
      }
    }

    const roadUpdates = await recordRoadTileChanges(client, changesByCity);
    await client.query('COMMIT');
    return {
      roads: createdRoads,
      roadUpdates,
      error: null,
      balance,
      constructionCost,
      roadsBuilt,
    };
  } catch (error) {
    await client.query('ROLLBACK').catch((rollbackError: unknown) => {
      console.error('Não foi possível reverter a construção da estrada:', rollbackError);
    });
    throw error;
  } finally {
    client.release();
  }
}

async function createCityAssembly(
  city: { name: string; centerX: number; centerY: number },
  userId: string,
): Promise<{ city: CityAssembly | null; error: CityPlacementError | null }> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
    const existingCities = await client.query<{ center_x: number; center_y: number }>(
      `SELECT center_x, center_y FROM city_assemblies`,
    );
    const existingRoads = await client.query<{ tile_x: number; tile_y: number }>(
      `SELECT tile_x, tile_y FROM road_tiles`,
    );
    const placementError = getCityPlacementError(
      { x: city.centerX, y: city.centerY },
      existingCities.rows.map((row) => ({ centerX: row.center_x, centerY: row.center_y })),
      (x, y) => landTileIds.has(mapGenerator.getTileAt(x, y).tileId),
      WORLD_CONFIG,
      existingRoads.rows.map((row) => ({ x: row.tile_x, y: row.tile_y })),
    );
    if (placementError) {
      await client.query('ROLLBACK');
      return { city: null, error: placementError };
    }

    const { rows } = await client.query<{
      id: string;
      name: string;
      center_x: number;
      center_y: number;
      minimum_wage: number;
      population: number;
      population_change_last_month: number;
      wellbeing: number;
      economy: number;
    }>(
      `INSERT INTO city_assemblies (id, name, center_x, center_y, created_by)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, name, center_x, center_y, population, population_change_last_month,
                 wellbeing, economy, minimum_wage`,
      [randomUUID(), city.name, city.centerX, city.centerY, userId],
    );
    const { rows: worldRows } = await client.query<{ current_year: number }>(
      `SELECT EXTRACT(YEAR FROM world_time AT TIME ZONE 'UTC')::int AS current_year
       FROM world_state
       WHERE id = 1
       FOR UPDATE`,
    );
    const currentYear = worldRows[0]?.current_year;
    if (currentYear === undefined) throw new Error('O relógio global não está inicializado.');
    await client.query(
      `INSERT INTO municipality_accounts
         (city_id, account_id, mayor_user_id, mandate_start_year, created_game_year)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        rows[0].id,
        `municipality:${rows[0].id}`,
        userId,
        getMunicipalMandateStartYear(currentYear),
        currentYear,
      ],
    );
    await client.query(
      'INSERT INTO player_wallets (user_id, balance) VALUES ($1, 0)',
      [`municipality:${rows[0].id}`],
    );
    await client.query('COMMIT');
    const row = rows[0];
    return {
      city: {
        id: row.id,
        name: row.name,
        centerX: row.center_x,
        centerY: row.center_y,
        minimumWage: row.minimum_wage,
        population: row.population,
        populationChangeLastMonth: row.population_change_last_month,
        wellbeing: row.wellbeing,
        economy: row.economy,
        zones: [],
      },
      error: null,
    };
  } catch (error) {
    await client.query('ROLLBACK').catch((rollbackError: unknown) => {
      console.error('Não foi possível reverter a criação da assembleia:', rollbackError);
    });
    throw error;
  } finally {
    client.release();
  }
}

async function replaceCityZones(
  cityId: string,
  zones: CityZoneInput[],
): Promise<{ city: CityAssembly | null; error: string | null }> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
    const { rows } = await client.query<{
      id: string;
      name: string;
      center_x: number;
      center_y: number;
      minimum_wage: number;
      population: number;
      population_change_last_month: number;
      economy: number;
    }>(
      `SELECT id, name, center_x, center_y,
              COALESCE((
                SELECT SUM(home.occupants)::integer
                FROM all_buildings AS home
                WHERE home.city_id = city_assemblies.id
              ), 0) AS population,
              population_change_last_month, economy, minimum_wage
       FROM city_assemblies WHERE id = $1 FOR UPDATE`,
      [cityId],
    );
    const cityRow = rows[0];
    if (!cityRow) {
      await client.query('ROLLBACK');
      return { city: null, error: 'city_not_found' };
    }
    const { rows: residenceRows } = await client.query<{
      occupants: number;
      wellbeing: number;
    }>(
      `SELECT occupants, wellbeing FROM all_buildings
       WHERE city_id = $1 AND building_type = ANY($2::text[]) AND status = 'completed'`,
      [cityId, CITY_RESIDENCE_TYPES],
    );
    const cityWellbeing = getAverageWellbeing(residenceRows);

    const normalizedZones: CityZone[] = [];
    for (const zone of zones) {
      const placementError = getCityZonePlacementError(
        zone,
        zone.type,
        { centerX: cityRow.center_x, centerY: cityRow.center_y },
        normalizedZones,
      );
      if (placementError) {
        await client.query('ROLLBACK');
        return { city: null, error: placementError };
      }
      normalizedZones.push({ ...zone, id: randomUUID(), cityId });
    }

    await client.query('DELETE FROM city_zones WHERE city_id = $1', [cityId]);
    for (const zone of normalizedZones) {
      await client.query(
        `INSERT INTO city_zones (id, city_id, zone_type, min_x, min_y, max_x, max_y)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [zone.id, cityId, zone.type, zone.minX, zone.minY, zone.maxX, zone.maxY],
      );
    }
    await client.query('COMMIT');
    return {
      city: {
        id: cityRow.id,
        name: cityRow.name,
        centerX: cityRow.center_x,
        centerY: cityRow.center_y,
        minimumWage: cityRow.minimum_wage,
        population: cityRow.population,
        populationChangeLastMonth: cityRow.population_change_last_month,
        wellbeing: cityWellbeing,
        economy: cityRow.economy,
        zones: normalizedZones,
      },
      error: null,
    };
  } catch (error) {
    await client.query('ROLLBACK').catch((rollbackError: unknown) => {
      console.error('Não foi possível reverter a atualização das regiões:', rollbackError);
    });
    throw error;
  } finally {
    client.release();
  }
}

async function createResidentialBuilding(
  type: ResidenceType,
  position: RoadPosition,
  userId: string,
  isMaster: boolean,
  allowedCityId?: string,
  desiredWorkersOverride?: number,
): Promise<{
  building: ResidentialBuilding | null;
  error:
    | ResidencePlacementError
    | 'insufficient_materials'
    | 'warehouse_required'
    | 'city_tile_limit'
    | 'world_tile_limit'
    | 'wrong_municipality'
    | 'export_import_center_limit'
    | null;
}> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
    let isFirstWarehouse = false;
    if (type === 'warehouse') {
      const { rows: warehouseRows } = await client.query<{ has_warehouse: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM player_warehouse_claims WHERE user_id = $1
         ) OR EXISTS (
           SELECT 1 FROM all_buildings WHERE building_type = 'warehouse' AND created_by = $1
         ) AS has_warehouse`,
        [userId],
      );
      isFirstWarehouse = !warehouseRows[0]?.has_warehouse;
    }

    const { rows: cityRows } = await client.query<{
      id: string;
      name: string;
      center_x: number;
      center_y: number;
      minimum_wage: number;
      population: number;
      economy: number;
      zones: CityZone[];
    }>(
      `SELECT city.id, city.name, city.center_x, city.center_y, city.minimum_wage,
              city.population, city.economy,
              COALESCE(
                json_agg(json_build_object(
                  'id', zone.id,
                  'cityId', zone.city_id,
                  'type', zone.zone_type,
                  'minX', zone.min_x,
                  'minY', zone.min_y,
                  'maxX', zone.max_x,
                  'maxY', zone.max_y
                ) ORDER BY zone.min_y, zone.min_x)
                  FILTER (WHERE zone.id IS NOT NULL),
                '[]'::json
              ) AS zones
       FROM city_assemblies AS city
       LEFT JOIN city_zones AS zone ON zone.city_id = city.id
       GROUP BY city.id`,
    );
    const { rows: buildingRows } = await client.query<ResidentialBuildingRow>(
      `SELECT ${ALL_BUILDING_COLUMNS}
       FROM all_buildings`,
    );
    const buildings = buildingRows.map(mapResidentialBuilding);
    const wellbeingByCity = getCityWellbeingById(buildingRows);
    const cities: CityAssembly[] = cityRows.map((city) => ({
      id: city.id,
      name: city.name,
      centerX: city.center_x,
      centerY: city.center_y,
      minimumWage: city.minimum_wage,
      population: city.population,
      wellbeing: wellbeingByCity.get(city.id) ?? 0,
      economy: city.economy,
      zones: city.zones,
    }));
    const { rows: roadRows } = await client.query<{ tile_x: number; tile_y: number }>(
      'SELECT tile_x, tile_y FROM road_tiles',
    );
    const roads = roadRows.map((road) => ({ x: road.tile_x, y: road.tile_y }));
    const placementError = getResidencePlacementError(
      type,
      position,
      cities,
      buildings,
      roads,
      (x, y) => landTileIds.has(mapGenerator.getTileAt(x, y).tileId),
      WORLD_CONFIG,
    );
    if (placementError) {
      await client.query('ROLLBACK');
      return { building: null, error: placementError };
    }

    const definition = RESIDENCES[type];
    const city = cities.find(
      (candidate) =>
        position.x >= candidate.centerX - MUNICIPAL_AREA_RADIUS &&
        position.y >= candidate.centerY - MUNICIPAL_AREA_RADIUS &&
        position.x + definition.width - 1 <= candidate.centerX + MUNICIPAL_AREA_RADIUS &&
        position.y + definition.height - 1 <= candidate.centerY + MUNICIPAL_AREA_RADIUS,
    );
    if (!city) {
      await client.query('ROLLBACK');
      return { building: null, error: 'outside_municipality' };
    }
    if (allowedCityId && city.id !== allowedCityId) {
      await client.query('ROLLBACK');
      return { building: null, error: 'wrong_municipality' };
    }
    if (type === 'export_import_center') {
      const { rows: existingCenters } = await client.query<{ exists: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM all_buildings
           WHERE created_by = $1 AND city_id = $2
             AND building_type = 'export_import_center'
         ) AS exists`,
        [userId, city.id],
      );
      if (existingCenters[0]?.exists) {
        await client.query('ROLLBACK');
        return { building: null, error: 'export_import_center_limit' };
      }
    }

    const tileUsage = await getPlayerOwnedTileUsage(client, userId);
    const tileLimitError = exceedsOwnedTileLimits({
      cityTiles: tileUsage.byCity.get(city.id) ?? 0,
      playerTiles: tileUsage.total,
      additionalTiles: definition.width * definition.height,
    });
    if (tileLimitError) {
      await client.query('ROLLBACK');
      return { building: null, error: tileLimitError };
    }

    let extensionWarehouseId: string | null = null;
    if (isWarehouseExtension(type)) {
      const constructionCenterX = position.x + definition.width / 2;
      const constructionCenterY = position.y + definition.height / 2;
      const { rows: nearbyWarehouses } = await client.query<{ id: string }>(
        `SELECT warehouse.id
         FROM all_buildings AS warehouse
         WHERE warehouse.building_type = 'warehouse'
           AND warehouse.status = 'completed'
           AND warehouse.created_by = $1
           AND POWER(warehouse.tile_x + $4 - $2::double precision, 2)
             + POWER(warehouse.tile_y + $4 - $3::double precision, 2) <= $5
         ORDER BY POWER(warehouse.tile_x + $4 - $2::double precision, 2)
             + POWER(warehouse.tile_y + $4 - $3::double precision, 2), warehouse.id
         LIMIT 1
         FOR SHARE`,
        [
          userId,
          constructionCenterX,
          constructionCenterY,
          RESIDENCES.warehouse.width / 2,
          LINK_RADIUS * LINK_RADIUS,
        ],
      );
      if (!nearbyWarehouses[0]) {
        await client.query('ROLLBACK');
        return { building: null, error: 'warehouse_required' };
      }
      extensionWarehouseId = nearbyWarehouses[0].id;
    }

    const initialStatus = isFirstWarehouse ? 'completed' : 'under_construction';
    const averageCityWage = await getCityAverageWage(client, city.id);
    const initialDesiredWorkers = getInitialDesiredWorkers(
      type,
      initialStatus,
      desiredWorkersOverride,
    );
    const constructionUnitCosts = await getEstimatedMaterialUnitCosts(client, userId);
    const constructionInvestment = estimateConstructionMaterialValue(
      definition.cost,
      constructionUnitCosts,
      new Map(),
    );
    if (!isFirstWarehouse && !isMaster) {
      const constructionCenterX = position.x + definition.width / 2;
      const constructionCenterY = position.y + definition.height / 2;
      const { rows: materialRows } = await client.query<{
        building_id: string;
        product_id: 'wood' | 'stone' | 'iron' | 'steel';
        quantity: number;
        source_type: 'warehouse' | 'galpao';
      }>(
        `WITH nearby_warehouses AS (
           SELECT warehouse.id, warehouse.tile_x, warehouse.tile_y,
                  POWER(
                    warehouse.tile_x
                      + CASE warehouse.building_type
                          WHEN 'silo' THEN $4::double precision
                          ELSE $5::double precision
                        END
                      - $2::double precision,
                    2
                  )
                    + POWER(
                        warehouse.tile_y
                          + CASE warehouse.building_type
                              WHEN 'silo' THEN $4::double precision
                              ELSE $5::double precision
                            END
                          - $3::double precision,
                        2
                      ) AS distance_squared
           FROM all_buildings AS warehouse
           WHERE warehouse.building_type IN ('warehouse', 'silo')
             AND warehouse.status = 'completed'
             AND warehouse.created_by = $1
             AND POWER(
                   warehouse.tile_x
                     + CASE warehouse.building_type
                         WHEN 'silo' THEN $4::double precision
                         ELSE $5::double precision
                       END
                     - $2::double precision,
                   2
                 )
               + POWER(
                   warehouse.tile_y
                     + CASE warehouse.building_type
                         WHEN 'silo' THEN $4::double precision
                         ELSE $5::double precision
                       END
                     - $3::double precision,
                   2
                 ) <= $6
         ),
         available_materials AS (
           SELECT warehouse.id AS parent_warehouse_id, warehouse.id AS building_id,
                  'warehouse'::text AS source_type, warehouse.distance_squared,
                  0 AS source_priority, stock.product_id,
                  GREATEST(stock.quantity - COALESCE(reserved.quantity, 0), 0)::int AS quantity
           FROM nearby_warehouses AS warehouse
           JOIN warehouse_stock AS stock ON stock.building_id = warehouse.id
           LEFT JOIN LATERAL (
             SELECT COALESCE(SUM(reservation.quantity), 0)::int AS quantity
             FROM export_import_offer_reservations reservation
             JOIN export_import_offers offer
               ON offer.id = reservation.offer_id
              AND offer.status = 'open' AND offer.remaining_quantity > 0
             WHERE reservation.source_building_id = warehouse.id
               AND offer.product_id = stock.product_id
           ) reserved ON TRUE
           WHERE stock.product_id IN ('wood', 'stone', 'iron', 'steel')
           UNION ALL
           SELECT warehouse.id AS parent_warehouse_id, galpao.id AS building_id,
                  'galpao'::text AS source_type, warehouse.distance_squared,
                  1 AS source_priority, stock.product_id,
                  GREATEST(stock.quantity - COALESCE(reserved.quantity, 0), 0)::int AS quantity
           FROM nearby_warehouses AS warehouse
           JOIN building_warehouse_links AS link ON link.warehouse_id = warehouse.id
           JOIN all_buildings AS galpao
             ON galpao.id = link.building_id
            AND galpao.building_type = 'galpao'
            AND galpao.status = 'completed'
           JOIN building_input_stock AS stock ON stock.building_id = galpao.id
           LEFT JOIN LATERAL (
             SELECT COALESCE(SUM(reservation.quantity), 0)::int AS quantity
             FROM export_import_offer_reservations reservation
             JOIN export_import_offers offer
               ON offer.id = reservation.offer_id
              AND offer.status = 'open' AND offer.remaining_quantity > 0
             WHERE reservation.source_building_id = galpao.id
               AND offer.product_id = stock.product_id
           ) reserved ON TRUE
           WHERE stock.product_id IN ('wood', 'stone', 'iron', 'steel')
         )
         SELECT building_id, product_id, quantity, source_type
         FROM available_materials
         ORDER BY distance_squared, parent_warehouse_id, source_priority, building_id`,
        [
          userId,
          constructionCenterX,
          constructionCenterY,
          RESIDENCES.silo.width / 2,
          RESIDENCES.warehouse.width / 2,
          LINK_RADIUS * LINK_RADIUS,
        ],
      );
      const withdrawals = planConstructionMaterialWithdrawals(
        materialRows.map((row) => ({
          buildingId: row.building_id,
          productId: row.product_id,
          quantity: row.quantity,
        })),
        definition.cost,
      );
      if (!withdrawals) {
        await client.query('ROLLBACK');
        return { building: null, error: 'insufficient_materials' };
      }
      const sourceTypeByBuilding = new Map(
        materialRows.map((row) => [row.building_id, row.source_type]),
      );
      for (const withdrawal of withdrawals) {
        const { rowCount } =
          sourceTypeByBuilding.get(withdrawal.buildingId) === 'galpao'
            ? await client.query(
                `UPDATE building_input_stock
                 SET quantity = quantity - $3
                 WHERE building_id = $1 AND product_id = $2 AND quantity >= $3`,
                [withdrawal.buildingId, withdrawal.productId, withdrawal.quantity],
              )
            : await client.query(
                `UPDATE warehouse_stock
                 SET quantity = quantity - $3
                 WHERE building_id = $1 AND product_id = $2 AND quantity >= $3`,
                [withdrawal.buildingId, withdrawal.productId, withdrawal.quantity],
              );
        if (rowCount !== 1) {
          throw new Error('O estoque de materiais mudou durante o início da construção.');
        }
      }
    }

    if (type === 'warehouse') {
      await client.query(
        'INSERT INTO player_warehouse_claims (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING',
        [userId],
      );
    }

    const { rows: numberRows } = await client.query<{ last_number: number }>(
      `INSERT INTO player_building_counters (user_id, building_type, last_number)
       VALUES ($1, $2, 1)
       ON CONFLICT (user_id, building_type)
       DO UPDATE SET last_number = player_building_counters.last_number + 1
       RETURNING last_number`,
      [userId, type],
    );
    const buildingNumber = numberRows[0]?.last_number;
    if (!buildingNumber) throw new Error('Não foi possível atribuir o número da construção.');

    const buildingId = randomUUID();
    const { rows } = await client.query<ResidentialBuildingRow>(
      `INSERT INTO all_buildings
         (id, building_type, building_number, tile_x, tile_y, city_id, status, completed_at, created_by,
          selected_input_product_id, selected_stock_product_id, wage, work_hours_per_day,
          desired_workers, fixed_desired_workers, price, rent, construction_started_world_time)
       VALUES ($1, $2, $3, $4, $5, $6, $7,
               CASE WHEN $7 = 'completed' THEN clock_timestamp() ELSE NULL END,
               $8, $9, $10, $11, 8, $12, $12, $13, $14,
               CASE WHEN $7 = 'under_construction'
                    THEN (SELECT world_time FROM world_state WHERE id = 1)
                    ELSE NULL
               END)
       RETURNING ${ALL_BUILDING_COLUMNS}`,
      [
        buildingId,
        type,
        buildingNumber,
        position.x,
        position.y,
        city.id,
        initialStatus,
        userId,
        definition.defaultInputProductId ?? null,
        definition.defaultOutputProductId ?? null,
        averageCityWage,
        initialDesiredWorkers,
        definition.defaultPrice ?? 10,
        definition.chargesRent === false ? 0 : 10,
      ],
    );
    let createdBuilding = rows[0];
    if (extensionWarehouseId) {
      await client.query(
        `INSERT INTO building_warehouse_links (building_id, warehouse_id)
         VALUES ($1, $2)`,
        [buildingId, extensionWarehouseId],
      );
      const { rows: linkedRows } = await client.query<ResidentialBuildingRow>(
        `UPDATE all_buildings
         SET warehouse_id = $2
         WHERE id = $1
         RETURNING ${ALL_BUILDING_COLUMNS}`,
        [buildingId, extensionWarehouseId],
      );
      createdBuilding = linkedRows[0];
    }
    for (const stock of getFirstWarehouseStartingStock(isFirstWarehouse)) {
      await client.query(
        'INSERT INTO warehouse_stock (building_id, product_id, quantity) VALUES ($1, $2, $3)',
        [buildingId, stock.productId, stock.quantity],
      );
    }
    if (createdBuilding.status === 'under_construction') {
      await assignIntermittentConstructionWorkers(client, buildingId);
      const { rows: refreshedRows } = await client.query<ResidentialBuildingRow>(
        `SELECT ${ALL_BUILDING_COLUMNS} FROM all_buildings WHERE id = $1`,
        [buildingId],
      );
      createdBuilding = refreshedRows[0];
    }
    await recordPlayerInvestment(client, userId, constructionInvestment, 'construction');
    await client.query('COMMIT');
    return { building: mapResidentialBuilding(createdBuilding), error: null };
  } catch (error) {
    await client.query('ROLLBACK').catch((rollbackError: unknown) => {
      console.error('Não foi possível reverter o início da construção residencial:', rollbackError);
    });
    throw error;
  } finally {
    client.release();
  }
}

async function completeResidentialBuilding(
  id: string,
): Promise<{ building: ResidentialBuilding | null; error: 'building_not_found' | 'building_already_complete' | null }> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
    const { rows: existingRows } = await client.query<{
      building_type: string;
      status: ResidentialBuilding['status'];
      city_id: string;
      tile_x: number;
      tile_y: number;
      selected_stock_product_id: string | null;
    }>(
      `SELECT building_type, status, city_id, tile_x, tile_y,
              selected_stock_product_id
       FROM all_buildings WHERE id = $1 FOR UPDATE`,
      [id],
    );
    if (!existingRows[0]) {
      await client.query('COMMIT');
      return { building: null, error: 'building_not_found' };
    }
    if (existingRows[0].status !== 'under_construction') {
      await client.query('COMMIT');
      return { building: null, error: 'building_already_complete' };
    }
    const definition = getResidenceDefinition(existingRows[0].building_type);
    if (!definition) throw new Error(`Tipo de construção inválido: ${existingRows[0].building_type}`);
    const shopDefaults = definition.kind === 'shop'
      ? await getShopCompletionDefaults(client, {
          id,
          type: definition.type,
          cityId: existingRows[0].city_id,
          tileX: existingRows[0].tile_x,
          tileY: existingRows[0].tile_y,
          selectedStockProductId: existingRows[0].selected_stock_product_id,
        })
      : null;
    const { rows } = await client.query<ResidentialBuildingRow>(
      `UPDATE all_buildings
       SET status = 'completed',
           completed_at = clock_timestamp(),
           desired_workers = COALESCE($3, LEAST(desired_workers, $2)),
           fixed_desired_workers = COALESCE($3, LEAST(fixed_desired_workers, $2)),
           price = COALESCE($4, price),
           wage = COALESCE($5, wage)
       WHERE id = $1 AND status = 'under_construction'
       RETURNING ${ALL_BUILDING_COLUMNS}`,
      [
        id,
        definition.maxWorkers,
        shopDefaults?.desiredWorkers ?? null,
        shopDefaults?.price ?? null,
        shopDefaults?.wage ?? null,
      ],
    );
    if (!rows[0]) throw new Error(`A obra ${id} mudou durante a conclusão.`);
    await limitJobAssignments(client, id, definition.maxWorkers);
    await client.query('COMMIT');
    return { building: mapResidentialBuilding(rows[0]), error: null };
  } catch (error) {
    await client.query('ROLLBACK').catch((rollbackError: unknown) => {
      console.error('Não foi possível reverter a conclusão da residência:', rollbackError);
    });
    throw error;
  } finally {
    client.release();
  }
}

function rejectWebSocketUpgrade(socket: Duplex, status: 400 | 401 | 403 | 404 | 503) {
  if (socket.destroyed) return;
  const statusText = status === 400
    ? 'Bad Request'
    : status === 401
      ? 'Unauthorized'
      : status === 403
        ? 'Forbidden'
        : status === 404
          ? 'Not Found'
          : 'Service Unavailable';
  socket.write(`HTTP/1.1 ${status} ${statusText}\r\nConnection: close\r\n\r\n`);
  socket.destroy();
}

async function synchronizeBuildingFootprintMetrics(): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('LOCK TABLE all_buildings IN SHARE ROW EXCLUSIVE MODE');
    const footprintEntries = Object.values(RESIDENCES).map((definition) => ({
      type: definition.type,
      tileCount: definition.width * definition.height,
    }));
    await client.query(
      `INSERT INTO building_footprint_catalog (building_type, tile_count)
       SELECT footprint.building_type, footprint.tile_count
       FROM UNNEST($1::text[], $2::smallint[]) AS footprint(building_type, tile_count)
       ON CONFLICT (building_type) DO UPDATE
       SET tile_count = EXCLUDED.tile_count`,
      [
        footprintEntries.map((entry) => entry.type),
        footprintEntries.map((entry) => entry.tileCount),
      ],
    );
    const { rows: unknownTypes } = await client.query<{ building_type: string }>(
      `SELECT DISTINCT building.building_type
       FROM all_buildings building
       LEFT JOIN building_footprint_catalog footprint
         ON footprint.building_type = building.building_type
       WHERE footprint.building_type IS NULL`,
    );
    if (unknownTypes.length > 0) {
      throw new Error(
        `Não há área cadastrada para as construções: ${unknownTypes.map((row) => row.building_type).join(', ')}.`,
      );
    }
    await client.query('DELETE FROM player_rank_metrics');
    await client.query(
      `INSERT INTO player_rank_metrics (user_id, building_tiles)
       SELECT building.created_by, SUM(footprint.tile_count)::integer
       FROM all_buildings building
       JOIN building_footprint_catalog footprint
         ON footprint.building_type = building.building_type
       GROUP BY building.created_by`,
    );
    const { rows: triggerRows } = await client.query<{ installed: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM pg_trigger
         WHERE tgname = 'all_buildings_rank_tiles_trigger'
           AND tgrelid = 'all_buildings'::regclass
           AND NOT tgisinternal
       ) AS installed`,
    );
    if (!triggerRows[0]?.installed) {
      await client.query(
        `CREATE TRIGGER all_buildings_rank_tiles_trigger
         AFTER INSERT OR DELETE ON all_buildings
         FOR EACH ROW EXECUTE FUNCTION update_player_building_tiles()`,
      );
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch((rollbackError: unknown) => {
      console.error('Não foi possível reverter a sincronização das áreas das construções:', rollbackError);
    });
    throw error;
  } finally {
    client.release();
  }
}

async function resetWorldState(): Promise<number> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
    const { rows: playerRows } = await authPool.query<{ id: string }>(
      'SELECT id::text AS id FROM "user"',
    );
    const playerIds = playerRows.map((player) => player.id);
    await client.query(
      `TRUNCATE TABLE city_assemblies, all_buildings, player_wallets,
                      player_building_counters, player_warehouse_claims,
                      player_rank_metrics, player_investment_history,
                      annual_tax_settlements, city_annual_tax_payments,
                      leaderboard_history_metadata, product_cost_history,
                      player_product_costs
       RESTART IDENTITY CASCADE`,
    );
    if (playerIds.length > 0) {
      await client.query(
        `INSERT INTO player_wallets (user_id, balance)
         SELECT profile.user_id, $2
         FROM UNNEST($1::text[]) AS profile(user_id)`,
        [playerIds, RESET_BALANCE],
      );
    }
    const { rowCount } = await client.query(
      `UPDATE world_state
       SET world_time = TIMESTAMPTZ '1100-01-01 06:00:00+00',
           last_real_at = clock_timestamp(),
           last_residence_relocation_day = NULL,
           last_population_change_day = NULL,
           last_immigration_day = NULL,
           last_job_allocation_day = NULL,
           last_payroll_day = NULL,
           last_dynamic_pricing_day = NULL,
           last_annual_tax_year = 1100,
           last_resident_qualification_year = 1100,
           last_warehouse_trade_slot = NULL,
           last_spoilage_day = NULL,
           last_full_world_sync_day = NULL,
           time_scale = 15
       WHERE id = 1`,
    );
    if (rowCount !== 1) throw new Error('O relógio global não está inicializado.');
    await client.query(
      `INSERT INTO leaderboard_history_metadata (id, investment_tracking_from_day)
       VALUES (1, DATE '1100-01-01')`,
    );
    await client.query('COMMIT');
    annualTaxProcessedYear = 1100;
    annualTaxRetryAfter = 0;
    dynamicPricingProcessedDay = null;
    dynamicPricingRetryAfter = 0;
    residentQualificationProcessedYear = 1100;
    residentQualificationRetryAfter = 0;
    mayoralElectionProcessedYear = 1100;
    mayoralElectionRetryAfter = 0;
    return playerIds.length;
  } catch (error) {
    await client.query('ROLLBACK').catch((rollbackError: unknown) => {
      console.error('Não foi possível reverter o reset global do mundo:', rollbackError);
    });
    throw error;
  } finally {
    client.release();
  }
}

async function resetPlayerState(userId: string): Promise<{
  buildingsRemoved: number;
  roadsRemoved: number;
  roadUpdates: CityRoadUpdate[];
}> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
    const { rows: occupiedHomes } = await client.query<{ id: string }>(
      `SELECT id FROM all_buildings
       WHERE created_by = $1 AND status = 'completed'
         AND building_type = ANY($2::text[]) AND occupants > 0
       ORDER BY id
       FOR UPDATE`,
      [userId, RESIDENCE_BUILDING_TYPES],
    );
    for (const home of occupiedHomes) {
      const evacuation = await evacuateResidentsFromResidence(client, home.id, userId);
      if (evacuation.status === 'insufficient_capacity') {
        throw new Error('residents_need_housing');
      }
    }
    await client.query(
      `DELETE FROM export_import_offers
       WHERE seller_center_id IN (
         SELECT id FROM all_buildings
         WHERE created_by = $1 AND building_type = 'export_import_center'
       )`,
      [userId],
    );
    const { rowCount: buildingsRemoved } = await client.query(
      'DELETE FROM all_buildings WHERE created_by = $1',
      [userId],
    );
    const { rows: removedRoads } = await client.query<{
      city_id: string;
      tile_x: number;
      tile_y: number;
    }>(
      `DELETE FROM road_tiles
       WHERE created_by = $1
       RETURNING city_id, tile_x, tile_y`,
      [userId],
    );
    const changesByCity = new Map<
      string,
      { x: number; y: number; operation: 'remove' }[]
    >();
    for (const road of removedRoads) {
      const changes = changesByCity.get(road.city_id) ?? [];
      changes.push({ x: road.tile_x, y: road.tile_y, operation: 'remove' });
      changesByCity.set(road.city_id, changes);
    }
    const roadUpdates = await recordRoadTileChanges(client, changesByCity);
    await client.query('DELETE FROM player_building_counters WHERE user_id = $1', [userId]);
    await client.query('DELETE FROM player_warehouse_claims WHERE user_id = $1', [userId]);
    await client.query('DELETE FROM player_rank_metrics WHERE user_id = $1', [userId]);
    await client.query('DELETE FROM player_investment_history WHERE user_id = $1', [userId]);
    await client.query('DELETE FROM product_cost_history WHERE user_id = $1', [userId]);
    await client.query('DELETE FROM player_product_costs WHERE user_id = $1', [userId]);
    await client.query(
      `INSERT INTO player_wallets (user_id, balance) VALUES ($1, $2)
       ON CONFLICT (user_id) DO UPDATE
       SET balance = EXCLUDED.balance, preferred_city_id = NULL`,
      [userId, STARTING_BALANCE],
    );
    await client.query('COMMIT');
    return {
      buildingsRemoved: buildingsRemoved ?? 0,
      roadsRemoved: removedRoads.length,
      roadUpdates,
    };
  } catch (error) {
    await client.query('ROLLBACK').catch((rollbackError: unknown) => {
      console.error('Não foi possível reverter o reset da conta:', rollbackError);
    });
    throw error;
  } finally {
    client.release();
  }
}

async function start() {
  const authEnvironment = getBetterAuthEnvironment();
  const authServer = createGameAuth(pool, authEnvironment);
  const auth = getAuthConfig(authEnvironment.baseURL);
  const requireAuth = requireAuthentication(auth);
  const requireMasterAuth = requireMaster();
  await migrateBetterAuthSchema(authServer);
  await authPool.query('SELECT id FROM "user" LIMIT 0');
  await Promise.all([redis.connect(), subscriber.connect()]);
  const schema = await readFile(
    fileURLToPath(new URL('../database/schema.sql', import.meta.url)),
    'utf8',
  );
  await pool.query(schema);
  const capacityClient = await pool.connect();
  try {
    await capacityClient.query('BEGIN');
    await capacityClient.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
    await removeCrossCityJobAssignments(capacityClient);
    const { rows: limitedBuildings } = await capacityClient.query<{
      id: string;
      building_type: ResidenceType;
    }>(
      `UPDATE all_buildings AS building
       SET desired_workers = LEAST(building.desired_workers, limits.maximum_workers),
           fixed_desired_workers = LEAST(building.fixed_desired_workers, limits.maximum_workers)
       FROM UNNEST($1::text[], $2::integer[]) AS limits(building_type, maximum_workers)
       WHERE building.building_type = limits.building_type
         AND building.status = 'completed'
         AND (building.desired_workers > limits.maximum_workers
           OR building.fixed_desired_workers > limits.maximum_workers)
       RETURNING building.id, building.building_type`,
      [
        Object.keys(RESIDENCES),
        Object.values(RESIDENCES).map((definition) => definition.maxWorkers),
      ],
    );
    for (const building of limitedBuildings) {
      await limitJobAssignments(
        capacityClient,
        building.id,
        RESIDENCES[building.building_type].maxWorkers,
      );
    }
    await capacityClient.query('COMMIT');
  } catch (error) {
    await capacityClient.query('ROLLBACK').catch((rollbackError: unknown) => {
      console.error('Não foi possível reverter o ajuste de funcionários às capacidades atuais:', rollbackError);
    });
    throw error;
  } finally {
    capacityClient.release();
  }
  const demandConfig = await readFile(
    fileURLToPath(new URL('../config/demanda_basica.txt', import.meta.url)),
    'utf8',
  );
  demandBasicByProduct = parseBasicDemandConfig(demandConfig);
  await pool.query(
    `INSERT INTO world_state (id, world_time, last_real_at)
     VALUES (1, TIMESTAMPTZ '1100-01-01 06:00:00+00', clock_timestamp())
     ON CONFLICT (id) DO NOTHING`,
  );
  await pool.query(
    `UPDATE world_state
     SET last_annual_tax_year = EXTRACT(YEAR FROM world_time AT TIME ZONE 'UTC')::int
     WHERE id = 1 AND last_annual_tax_year IS NULL`,
  );
  const { rows: annualTaxStateRows } = await pool.query<{
    last_annual_tax_year: number | null;
  }>('SELECT last_annual_tax_year FROM world_state WHERE id = 1');
  annualTaxProcessedYear = annualTaxStateRows[0]?.last_annual_tax_year ?? null;
  await pool.query(
    `UPDATE world_state
     SET last_resident_qualification_year =
           EXTRACT(YEAR FROM world_time AT TIME ZONE 'UTC')::int
     WHERE id = 1 AND last_resident_qualification_year IS NULL`,
  );
  const { rows: residentQualificationStateRows } = await pool.query<{
    last_resident_qualification_year: number | null;
  }>('SELECT last_resident_qualification_year FROM world_state WHERE id = 1');
  residentQualificationProcessedYear =
    residentQualificationStateRows[0]?.last_resident_qualification_year ?? null;
  await pool.query(
    `UPDATE world_state
     SET last_road_connectivity_year =
           EXTRACT(YEAR FROM world_time AT TIME ZONE 'UTC')::int - 1
     WHERE id = 1 AND last_road_connectivity_year IS NULL`,
  );
  const { rows: roadConnectivityStateRows } = await pool.query<{
    last_road_connectivity_year: number | null;
  }>('SELECT last_road_connectivity_year FROM world_state WHERE id = 1');
  roadConnectivityProcessedYear =
    roadConnectivityStateRows[0]?.last_road_connectivity_year ?? null;
  const residentClient = await pool.connect();
  try {
    await residentClient.query('BEGIN');
    await residentClient.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
    await initializeResidentPopulation(residentClient);
    await enforceCityRentCeilings(residentClient);
    await residentClient.query('COMMIT');
  } catch (error) {
    await residentClient.query('ROLLBACK').catch((rollbackError: unknown) => {
      console.error('Não foi possível reverter a inicialização dos moradores:', rollbackError);
    });
    throw error;
  } finally {
    residentClient.release();
  }
  await ensureMunicipalityAccounts();
  await advanceMunicipalMandatesThroughCurrentYear();
  await synchronizeBuildingFootprintMetrics();
  await initializePreferredCities();
  await pool.query(
    `INSERT INTO leaderboard_history_metadata (id, investment_tracking_from_day)
     SELECT 1, (world_time AT TIME ZONE 'UTC')::date
     FROM world_state WHERE id = 1
     ON CONFLICT (id) DO NOTHING`,
  );
  await Promise.all([
    subscriber.subscribe(SNAPSHOT_CHANNEL, (message) => broadcast(message)),
    subscriber.subscribe(CITIES_CHANNEL, (message) => {
      void deliverCities(message).catch((error: unknown) => {
        console.error('Não foi possível distribuir a atualização das cidades:', error);
      });
    }),
    subscriber.subscribe(ROAD_CHANGES_CHANNEL, (message) => {
      void deliverRoadChanges(message).catch((error: unknown) => {
        console.error('Não foi possível distribuir as mudanças de estradas:', error);
      });
    }),
  ]);

  app.all('/api/auth/*', toNodeHandler(authServer));
  app.use(express.json({ limit: '16kb' }));
  app.get('/api/health', (_request, response) => {
    void Promise.all([
      pool.query('SELECT 1'),
      authPool.query('SELECT id FROM "user" LIMIT 0'),
      redis.ping(),
    ])
      .then(() => response.json({ status: 'ok' }))
      .catch((error: unknown) => {
        console.error('Verificação de saúde do mundo falhou:', error);
        response.status(503).json({ status: 'unavailable' });
      });
  });
  app.get('/api/me', requireAuth, (request, response) => {
    const userId = authenticatedUserIds.get(request);
    if (!userId) {
      response.status(401).json({ error: 'unauthorized' });
      return;
    }
    void isMasterUser(userId)
      .then((isMaster) => response.json({ isMaster }))
      .catch((error: unknown) => {
        console.error('Não foi possível consultar a permissão da conta:', error);
        response.status(503).json({ error: 'authorization_unavailable' });
      });
  });
  app.get('/api/wallet', requireAuth, (request, response) => {
    const userId = authenticatedUserIds.get(request);
    if (!userId) {
      response.status(401).json({ error: 'unauthorized' });
      return;
    }
    // Cria a carteira com o saldo inicial no primeiro acesso, de forma idempotente.
    void pool
      .query(
        `INSERT INTO player_wallets (user_id, balance) VALUES ($1, $2)
         ON CONFLICT (user_id) DO NOTHING`,
        [userId, STARTING_BALANCE],
      )
      .then(() =>
        pool.query<{
          balance: string;
          preferred_city_id: string | null;
          preferred_city_name: string | null;
          preferred_city_center_x: number | null;
          preferred_city_center_y: number | null;
        }>(
          `SELECT wallet.balance::text,
                  city.id AS preferred_city_id,
                  city.name AS preferred_city_name,
                  city.center_x AS preferred_city_center_x,
                  city.center_y AS preferred_city_center_y
           FROM player_wallets wallet
           LEFT JOIN city_assemblies city ON city.id = wallet.preferred_city_id
           WHERE wallet.user_id = $1`,
          [userId],
        ),
      )
      .then(({ rows }) => {
        const wallet = rows[0];
        if (!wallet) throw new Error('A carteira do jogador não foi encontrada.');
        response.json({
          balance: Number(wallet.balance),
          preferredCity: wallet.preferred_city_id
            ? {
                id: wallet.preferred_city_id,
                name: wallet.preferred_city_name,
                centerX: wallet.preferred_city_center_x,
                centerY: wallet.preferred_city_center_y,
              }
            : null,
        });
      })
      .catch((error: unknown) => {
        console.error('Não foi possível consultar a carteira:', error);
        response.status(503).json({ error: 'wallet_unavailable' });
      });
  });
  app.get('/api/rankings', requireAuth, (request, response) => {
    const userId = authenticatedUserIds.get(request);
    if (!userId) {
      response.status(401).json({ error: 'unauthorized' });
      return;
    }
    const periodDays =
      request.query.days === undefined
        ? 30
        : request.query.days === '30'
          ? 30
          : request.query.days === '365'
            ? LEADERBOARD_HISTORY_DAYS
            : null;
    if (periodDays === null) {
      response.status(400).json({ error: 'invalid_ranking_period' });
      return;
    }
    void (async () => {
      const { rows: clockRows } = await pool.query<{ day: string }>(
        `SELECT to_char(world_time AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day
         FROM world_state WHERE id = 1`,
      );
      const worldDay = clockRows[0]?.day;
      if (!worldDay) {
        response.status(503).json({ error: 'world_unavailable' });
        return;
      }

      const [
        playerResult,
        marketPriceResult,
        productCostResult,
        buildingResult,
        buildingTilesResult,
        activityResult,
        profitResult,
        investmentResult,
        roadTilesResult,
        trackingResult,
      ] = await Promise.all([
        authPool.query<{ id: string; name: string | null }>(
          `SELECT id, name
           FROM "user"
           ORDER BY name, id`,
        ),
        pool.query<{ product_id: string; average_price: string }>(
          `SELECT product_id, AVG(price)::text AS average_price
           FROM warehouse_product_settings
           WHERE mode = 'sell' AND price > 0
           GROUP BY product_id`,
        ),
        pool.query<{ player_id: string; product_id: string; unit_cost: string }>(
          `SELECT user_id AS player_id, product_id, unit_cost::text
           FROM player_product_costs`,
        ),
        pool.query<{ player_id: string; building_type: string }>(
          `SELECT created_by AS player_id, building_type
           FROM all_buildings`,
        ),
        pool.query<{ player_id: string; building_tiles: string }>(
          `SELECT user_id AS player_id, building_tiles::text
           FROM player_rank_metrics`,
        ),
        pool.query<{
          player_id: string;
          building_type: string;
          product_id: string | null;
          activity: 'shop_sales' | 'trade_sales' | 'production';
          quantity: string;
        }>(
          `SELECT building.created_by AS player_id,
                  building.building_type,
                  NULL::text AS product_id,
                  'shop_sales'::text AS activity,
                  SUM(history.units_sold)::text AS quantity
           FROM commerce_history history
           JOIN all_buildings building ON building.id = history.building_id
           WHERE history.day BETWEEN $1::date - ($2::integer - 1) AND $1::date
           GROUP BY building.created_by, building.building_type
           UNION ALL
           SELECT seller.created_by AS player_id,
                  seller.building_type,
                  history.product_id,
                  'trade_sales'::text AS activity,
                  SUM(history.quantity)::text AS quantity
           FROM warehouse_trade_history history
           JOIN all_buildings seller ON seller.id = history.seller_id
           WHERE history.day BETWEEN $1::date - ($2::integer - 1) AND $1::date
           GROUP BY seller.created_by, seller.building_type, history.product_id
           UNION ALL
           SELECT building.created_by AS player_id,
                  building.building_type,
                  history.product_id,
                  'production'::text AS activity,
                  SUM(history.produced)::text AS quantity
           FROM production_history history
           JOIN all_buildings building ON building.id = history.building_id
           WHERE history.day BETWEEN $1::date - ($2::integer - 1) AND $1::date
             AND history.produced > 0
           GROUP BY building.created_by, building.building_type, history.product_id`,
          [worldDay, periodDays],
        ),
        pool.query<{ player_id: string; income: string; expenses: string }>(
          `WITH financial_flows AS (
             SELECT building.created_by AS player_id,
                    COALESCE(SUM(history.units_sold::bigint * history.sale_price), 0) AS income,
                    COALESCE(SUM(history.product_expense), 0) AS expenses
             FROM commerce_history history
             JOIN all_buildings building ON building.id = history.building_id
             WHERE history.day BETWEEN $1::date - ($2::integer - 1) AND $1::date
             GROUP BY building.created_by
             UNION ALL
             SELECT building.created_by, COALESCE(SUM(history.rent_revenue), 0), 0::numeric
             FROM residence_rent_history history
             JOIN all_buildings building ON building.id = history.building_id
             WHERE history.day BETWEEN $1::date - ($2::integer - 1) AND $1::date
             GROUP BY building.created_by
             UNION ALL
             SELECT seller.created_by,
                    COALESCE(SUM(history.quantity::bigint * history.unit_price), 0),
                    0::numeric
             FROM warehouse_trade_history history
             JOIN all_buildings seller ON seller.id = history.seller_id
             WHERE history.day BETWEEN $1::date - ($2::integer - 1) AND $1::date
             GROUP BY seller.created_by
             UNION ALL
             SELECT buyer.created_by, 0::numeric,
                    COALESCE(SUM(history.quantity::bigint * history.unit_price), 0)
             FROM warehouse_trade_history history
             JOIN all_buildings buyer ON buyer.id = history.buyer_id
             WHERE history.day BETWEEN $1::date - ($2::integer - 1) AND $1::date
             GROUP BY buyer.created_by
             UNION ALL
             SELECT building.created_by, 0::numeric,
                    COALESCE(SUM(history.employee_expense), 0)
             FROM building_payroll_history history
             JOIN all_buildings building ON building.id = history.building_id
             WHERE history.day BETWEEN $1::date - ($2::integer - 1) AND $1::date
             GROUP BY building.created_by
           )
           SELECT player_id,
                  SUM(income)::text AS income,
                  SUM(expenses)::text AS expenses
           FROM financial_flows
           GROUP BY player_id`,
          [worldDay, periodDays],
        ),
        pool.query<{ player_id: string; amount: string }>(
          `SELECT user_id AS player_id, SUM(amount)::text AS amount
           FROM player_investment_history
           WHERE day BETWEEN $1::date - ($2::integer - 1) AND $1::date
           GROUP BY user_id`,
          [worldDay, periodDays],
        ),
        pool.query<{ player_id: string; road_tiles: string }>(
          `SELECT created_by AS player_id, COUNT(*)::text AS road_tiles
           FROM road_tiles
           GROUP BY created_by`,
        ),
        pool.query<{
          sales_since: string;
          production_since: string;
          profit_since: string;
          investment_since: string;
        }>(
          `SELECT
             to_char(
               GREATEST(
                 $1::date - ($2::integer - 1),
                 COALESCE(
                   GREATEST(
                     (SELECT MIN(day) FROM commerce_history),
                     (SELECT MIN(day) FROM warehouse_trade_history)
                   ),
                   $1::date
                 )
               ),
               'YYYY-MM-DD'
             ) AS sales_since,
             to_char(
               GREATEST(
                 $1::date - ($2::integer - 1),
                 COALESCE((SELECT MIN(day) FROM production_history), $1::date)
               ),
               'YYYY-MM-DD'
             ) AS production_since,
             to_char(
               GREATEST(
                 $1::date - ($2::integer - 1),
                 COALESCE(
                   GREATEST(
                     (SELECT MIN(day) FROM commerce_history),
                     (SELECT MIN(day) FROM residence_rent_history),
                     (SELECT MIN(day) FROM warehouse_trade_history),
                     (SELECT MIN(day) FROM building_payroll_history)
                   ),
                   $1::date
                 )
               ),
               'YYYY-MM-DD'
             ) AS profit_since,
             to_char(
               GREATEST(
                 $1::date - ($2::integer - 1),
                 COALESCE(metadata.investment_tracking_from_day, $1::date)
               ),
               'YYYY-MM-DD'
             ) AS investment_since
           FROM (SELECT 1) singleton
           LEFT JOIN leaderboard_history_metadata metadata ON metadata.id = 1`,
          [worldDay, LEADERBOARD_HISTORY_DAYS],
        ),
      ]);

      const players = playerResult.rows.map((row) => ({
        playerId: row.id,
        playerName: row.name?.trim() || `Jogador ${row.id.slice(0, 8)}`,
      }));
      const marketPrices = new Map(
        marketPriceResult.rows.map((row) => [row.product_id, Number(row.average_price)]),
      );
      const productCostsByPlayer = new Map<string, Map<string, number>>();
      for (const row of productCostResult.rows) {
        const productCosts = productCostsByPlayer.get(row.player_id) ?? new Map<string, number>();
        productCosts.set(row.product_id, Number(row.unit_cost));
        productCostsByPlayer.set(row.player_id, productCosts);
      }
      const companyValueByPlayer = new Map<string, number>();
      for (const row of buildingResult.rows) {
        const definition = getResidenceDefinition(row.building_type);
        if (!definition) {
          throw new Error(`Tipo de construção inválido no ranking: ${row.building_type}`);
        }
        const value = estimateConstructionMaterialValue(
          definition.cost,
          productCostsByPlayer.get(row.player_id) ?? new Map<string, number>(),
          marketPrices,
        );
        companyValueByPlayer.set(
          row.player_id,
          (companyValueByPlayer.get(row.player_id) ?? 0) + value,
        );
      }
      for (const [playerId, value] of companyValueByPlayer) {
        companyValueByPlayer.set(playerId, roundCurrency(value));
      }
      const buildingTilesByPlayer = new Map(
        buildingTilesResult.rows.map((row) => [row.player_id, Number(row.building_tiles)]),
      );
      const roadTilesByPlayer = new Map(
        roadTilesResult.rows.map((row) => [row.player_id, Number(row.road_tiles)]),
      );
      const salesByPlayerAndProduct = new Map<string, Map<string, number>>();
      const productionByPlayerAndProduct = new Map<string, Map<string, number>>();
      const addProductActivity = (
        target: Map<string, Map<string, number>>,
        playerId: string,
        productId: string,
        quantity: number,
      ): void => {
        const productQuantities = target.get(playerId) ?? new Map<string, number>();
        productQuantities.set(productId, (productQuantities.get(productId) ?? 0) + quantity);
        target.set(playerId, productQuantities);
      };
      for (const row of activityResult.rows) {
        const quantity = Number(row.quantity);
        if (!Number.isFinite(quantity) || quantity < 0) {
          throw new Error('O histórico de atividade contém uma quantidade inválida.');
        }
        const productId = row.product_id ??
          (isPlayerBuildableConstructionType(row.building_type)
            ? getSelectedOutputProductId(row.building_type, null)
            : null);
        if (!productId) {
          throw new Error(`Não há produto associado à atividade de ${row.building_type}.`);
        }
        addProductActivity(
          row.activity === 'production' ? productionByPlayerAndProduct : salesByPlayerAndProduct,
          row.player_id,
          productId,
          quantity,
        );
      }
      const profitByPlayer = new Map(
        profitResult.rows.map((row) => [
          row.player_id,
          roundCurrency(Number(row.income) - Number(row.expenses)),
        ]),
      );
      const investmentByPlayer = new Map(
        investmentResult.rows.map((row) => [row.player_id, roundCurrency(Number(row.amount))]),
      );
      const rank = (scores: Map<string, number>) =>
        rankPlayers(
          players.map((player) => ({
            ...player,
            score: scores.get(player.playerId) ?? 0,
          })),
          userId,
        );
      const productRankings = PRODUCTS.map((product) => ({
        productId: product.id,
        sales: rank(
          new Map(
            players.map((player) => [
              player.playerId,
              salesByPlayerAndProduct.get(player.playerId)?.get(product.id) ?? 0,
            ]),
          ),
        ),
        production: rank(
          new Map(
            players.map((player) => [
              player.playerId,
              productionByPlayerAndProduct.get(player.playerId)?.get(product.id) ?? 0,
            ]),
          ),
        ),
      }));
      response.json({
        periodDays,
        worldDay,
        historyAvailableSince: trackingResult.rows[0] ?? null,
        companyValue: rank(companyValueByPlayer),
        buildingTiles: rank(buildingTilesByPlayer),
        roadTiles: rank(roadTilesByPlayer),
        products: productRankings,
        profit: rank(profitByPlayer),
        investment: rank(investmentByPlayer),
      });
    })().catch((error: unknown) => {
      console.error('Não foi possível calcular os rankings do mundo:', error);
      response.status(503).json({ error: 'rankings_unavailable' });
    });
  });
  app.get('/api/accounting', requireAuth, (request, response) => {
    const userId = authenticatedUserIds.get(request);
    if (!userId) {
      response.status(401).json({ error: 'unauthorized' });
      return;
    }
    const periodDays =
      request.query.days === undefined ? 30 : parseAccountingPeriodDays(request.query.days);
    if (periodDays === null) {
      response.status(400).json({ error: 'invalid_accounting_period' });
      return;
    }
    const requestedCity = request.query.city;
    const requestedCityId =
      requestedCity === undefined || requestedCity === 'all'
        ? null
        : typeof requestedCity === 'string' &&
            /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(requestedCity)
          ? requestedCity
          : undefined;
    if (requestedCityId === undefined) {
      response.status(400).json({ error: 'invalid_accounting_city' });
      return;
    }
    const municipalityCityId = authenticatedMunicipalityCityIds.get(request) ?? null;
    if (municipalityCityId && requestedCityId && municipalityCityId !== requestedCityId) {
      response.status(400).json({ error: 'invalid_accounting_city' });
      return;
    }
    const cityId = municipalityCityId ?? requestedCityId;
    void (async () => {
      const { rows: clockRows } = await pool.query<{ day: string; year: number }>(
        `SELECT to_char(world_time AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
                EXTRACT(YEAR FROM world_time AT TIME ZONE 'UTC')::int AS year
         FROM world_state WHERE id = 1`,
      );
      const day = clockRows[0]?.day;
      if (!day) {
        response.status(503).json({ error: 'world_unavailable' });
        return;
      }
      if (cityId !== null) {
        const { rowCount } = await pool.query(
          'SELECT 1 FROM city_assemblies WHERE id = $1',
          [cityId],
        );
        if (!rowCount) {
          response.status(400).json({ error: 'invalid_accounting_city' });
          return;
        }
      }
      const weekOffset =
        request.query.week === undefined ? 0 : parseAccountingWeekOffset(request.query.week);
      if (weekOffset === null) {
        response.status(400).json({ error: 'invalid_accounting_week' });
        return;
      }
      const weekRange = getAccountingWeekRange(day, weekOffset);

      const [
        shopResult,
        payrollResult,
        warehouseBuildingsResult,
        productResult,
        productFlowResult,
        stockLossResult,
        productCostResult,
        residenceResult,
        productionResult,
        farmResult,
        weeklyFinanceResult,
        employeeCountResult,
        assetBuildingsResult,
        inventoryWarehouseResult,
        inventoryInputResult,
        marketPriceResult,
        schoolResult,
        immigrationResult,
      ] = await Promise.all([
        pool.query<{
          id: string;
          building_type: ResidenceType;
          status: ResidentialBuilding['status'];
          building_number: number;
          tile_x: number;
          tile_y: number;
          desired_workers: number;
          fixed_desired_workers: number;
          desired_workers_by_work_points: boolean;
          desired_work_points_per_day: number;
          max_work_points_enabled: boolean;
          max_work_points_target: number;
          employed: number;
          work_hours_per_day: number;
          wage: string;
          wage_by_technique: boolean;
          wage_per_technique_rate: string;
          average_worker_technique: number | null;
          minimum_worker_technique: number;
          price: string;
          employee_expense: string;
          revenue: string;
          units_sold: string;
          units_lost: string;
        }>(
          `SELECT building.id, building.building_type, building.status, building.building_number,
                  building.tile_x, building.tile_y, building.desired_workers,
                  building.fixed_desired_workers, building.desired_workers_by_work_points,
                  building.desired_work_points_per_day, building.max_work_points_enabled,
                  building.max_work_points_target,
                  COALESCE((SELECT SUM(j.count)::int FROM job_assignments j
                            WHERE j.workplace_id = building.id), 0) AS employed,
                  building.work_hours_per_day, building.wage, building.wage_by_technique,
                  building.wage_per_technique_rate,
                  ${AVERAGE_WORKER_TECHNIQUE_SQL('building.id')} AS average_worker_technique,
                  building.minimum_worker_technique, building.price,
                  COALESCE(SUM(history.employee_expense), 0)::text AS employee_expense,
                  COALESCE(SUM(history.units_sold::bigint * history.sale_price), 0)::text AS revenue,
                  COALESCE(SUM(history.units_sold), 0)::text AS units_sold,
                  COALESCE(SUM(history.units_lost), 0)::text AS units_lost
           FROM all_buildings building
           LEFT JOIN commerce_history history
             ON history.building_id = building.id
            AND history.day BETWEEN $2::date - ($4::integer - 1) AND $2::date
           WHERE building.created_by = $1
             AND building.building_type = ANY($3::text[])
             AND ($5::uuid IS NULL OR building.city_id = $5)
           GROUP BY building.id, building.building_type, building.building_number,
                    building.tile_x, building.tile_y
           ORDER BY building.building_type, building.building_number`,
          [userId, day, SHOP_TYPES, periodDays, cityId],
        ),
        pool.query<{ employee_expense: string }>(
          `SELECT COALESCE(SUM(history.employee_expense), 0)::text AS employee_expense
           FROM building_payroll_history history
           JOIN all_buildings building ON building.id = history.building_id
           WHERE building.created_by = $1
             AND building.building_type IN ('warehouse', 'silo')
             AND history.day BETWEEN $2::date - ($3::integer - 1) AND $2::date
             AND ($4::uuid IS NULL OR building.city_id = $4)`,
          [userId, day, periodDays, cityId],
        ),
        pool.query<{
          id: string;
          building_number: number;
          tile_x: number;
          tile_y: number;
        }>(
          `SELECT id, building_number, tile_x, tile_y
           FROM all_buildings
           WHERE created_by = $1 AND building_type IN ('warehouse', 'silo')
             AND ($2::uuid IS NULL OR city_id = $2)
           ORDER BY building_number`,
          [userId, cityId],
        ),
        pool.query<{
          product_id: string;
          bought_quantity: string;
          purchase_expense: string;
          sold_quantity: string;
          sales_revenue: string;
        }>(
          `SELECT history.product_id,
                  SUM(CASE WHEN buyer.id IS NOT NULL
                               AND ($4::uuid IS NULL OR buyer.city_id = $4)
                           THEN history.quantity ELSE 0 END)::text AS bought_quantity,
                  SUM(CASE WHEN buyer.id IS NOT NULL
                               AND ($4::uuid IS NULL OR buyer.city_id = $4)
                           THEN history.quantity::bigint * history.unit_price ELSE 0 END)::text
                    AS purchase_expense,
                  SUM(CASE WHEN seller.id IS NOT NULL
                               AND ($4::uuid IS NULL OR seller.city_id = $4)
                           THEN history.quantity ELSE 0 END)::text AS sold_quantity,
                  SUM(CASE WHEN seller.id IS NOT NULL
                               AND ($4::uuid IS NULL OR seller.city_id = $4)
                           THEN history.quantity::bigint * history.unit_price ELSE 0 END)::text
                    AS sales_revenue
           FROM warehouse_trade_history history
           LEFT JOIN all_buildings buyer
             ON buyer.id = history.buyer_id AND buyer.created_by = $1
           LEFT JOIN all_buildings seller
             ON seller.id = history.seller_id AND seller.created_by = $1
           WHERE history.day BETWEEN $2::date - ($3::integer - 1) AND $2::date
             AND (
               (buyer.id IS NOT NULL AND ($4::uuid IS NULL OR buyer.city_id = $4))
               OR (seller.id IS NOT NULL AND ($4::uuid IS NULL OR seller.city_id = $4))
             )
           GROUP BY history.product_id
           ORDER BY history.product_id`,
          [userId, day, periodDays, cityId],
        ),
        pool.query<{
          product_id: string;
          produced_quantity: string;
          imported_quantity: string;
          exported_quantity: string;
          residential_consumption: string;
          production_input_consumption: string;
        }>(
          `WITH product_ids AS (
             SELECT UNNEST($6::text[]) AS product_id
           ), production AS (
             SELECT COALESCE(
                      history.product_id,
                      building.selected_stock_product_id,
                      definition.stock_product_id
                    ) AS product_id,
                    SUM(history.produced)::text AS quantity
             FROM production_history history
             JOIN all_buildings building ON building.id = history.building_id
             JOIN UNNEST($4::text[], $5::text[])
               AS definition(building_type, stock_product_id)
               ON definition.building_type = building.building_type
             WHERE building.created_by = $1
               AND history.day BETWEEN $2::date - ($3::integer - 1) AND $2::date
               AND ($7::uuid IS NULL OR building.city_id = $7)
             GROUP BY COALESCE(
                        history.product_id,
                        building.selected_stock_product_id,
                        definition.stock_product_id
                      )
           ), trades AS (
             SELECT history.product_id,
                    SUM(history.quantity) FILTER (
                      WHERE buyer.created_by = $1 AND seller.created_by <> $1
                        AND ($7::uuid IS NULL OR buyer.city_id = $7)
                    )::text AS imported,
                    SUM(history.quantity) FILTER (
                      WHERE seller.created_by = $1 AND buyer.created_by <> $1
                        AND ($7::uuid IS NULL OR seller.city_id = $7)
                    )::text AS exported
             FROM warehouse_trade_history history
             JOIN all_buildings buyer ON buyer.id = history.buyer_id
             JOIN all_buildings seller ON seller.id = history.seller_id
             WHERE history.day BETWEEN $2::date - ($3::integer - 1) AND $2::date
               AND (
                 (buyer.created_by = $1 AND ($7::uuid IS NULL OR buyer.city_id = $7))
                 OR (seller.created_by = $1 AND ($7::uuid IS NULL OR seller.city_id = $7))
               )
             GROUP BY history.product_id
           ), residential AS (
             SELECT history.product_id, SUM(history.quantity)::text AS quantity
             FROM residence_consumption history
             JOIN all_buildings building ON building.id = history.building_id
             WHERE building.created_by = $1
               AND history.day BETWEEN $2::date - ($3::integer - 1) AND $2::date
               AND ($7::uuid IS NULL OR building.city_id = $7)
             GROUP BY history.product_id
           ), production_inputs AS (
             SELECT history.product_id, SUM(history.quantity)::text AS quantity
             FROM production_input_history history
             JOIN all_buildings building ON building.id = history.building_id
             WHERE building.created_by = $1
               AND history.day BETWEEN $2::date - ($3::integer - 1) AND $2::date
               AND ($7::uuid IS NULL OR building.city_id = $7)
             GROUP BY history.product_id
           )
           SELECT product_ids.product_id,
                  COALESCE(production.quantity, '0') AS produced_quantity,
                  COALESCE(trades.imported, '0') AS imported_quantity,
                  COALESCE(trades.exported, '0') AS exported_quantity,
                  COALESCE(residential.quantity, '0') AS residential_consumption,
                  COALESCE(production_inputs.quantity, '0') AS production_input_consumption
           FROM product_ids
           LEFT JOIN production USING (product_id)
           LEFT JOIN trades USING (product_id)
           LEFT JOIN residential USING (product_id)
           LEFT JOIN production_inputs USING (product_id)`,
          [
            userId,
            day,
            periodDays,
            PRODUCT_PRODUCER_DEFINITIONS.map((definition) => definition.type),
            PRODUCT_PRODUCER_DEFINITIONS.map((definition) => definition.stockProductId ?? ''),
            PRODUCTS.map((product) => product.id),
            cityId,
          ],
        ),
        pool.query<{
          product_id: string;
          location: 'shop' | 'warehouse' | 'other';
          units_lost: string;
        }>(
          `SELECT history.product_id,
                  CASE
                    WHEN building.building_type = ANY($2::text[]) THEN 'shop'
                    WHEN building.building_type IN ('warehouse', 'silo') THEN 'warehouse'
                    ELSE 'other'
                  END AS location,
                  SUM(history.units_lost)::text AS units_lost
           FROM inventory_spoilage_history history
           JOIN all_buildings building ON building.id = history.building_id
           WHERE building.created_by = $1
             AND ($5::uuid IS NULL OR building.city_id = $5)
             AND history.day BETWEEN $3::date - ($4::integer - 1) AND $3::date
           GROUP BY history.product_id, location`,
          [userId, SHOP_TYPES, day, periodDays, cityId],
        ),
        pool.query<{
          product_id: string;
          unit_cost: string;
          updated_day: string;
          opening_stock_quantity: number | null;
        }>(
          `SELECT cost.product_id, cost.unit_cost::text,
                  to_char(cost.updated_day, 'YYYY-MM-DD') AS updated_day,
                  history.opening_stock_quantity::float8 AS opening_stock_quantity
           FROM player_product_costs cost
           LEFT JOIN product_cost_history history
             ON history.user_id = cost.user_id
            AND history.product_id = cost.product_id
            AND history.day = cost.updated_day
           WHERE cost.user_id = $1`,
          [userId],
        ),
        pool.query<{
          id: string;
          city_id: string;
          building_type: ResidenceType;
          building_number: number;
          tile_x: number;
          tile_y: number;
          status: ResidentialBuilding['status'];
          rent: number;
          occupants: number;
          daily_income: number;
          monthly_products_cost: number;
          rent_revenue: string;
        }>(
          `SELECT building.id, building.city_id, building.building_type, building.building_number,
                  building.tile_x, building.tile_y, building.status, building.rent,
                  building.occupants,
                  COALESCE(payroll.total, 0)::float8
                    / GREATEST(building.occupants, 1) AS daily_income,
                  COALESCE(product_totals.monthly_products_cost, 0)::float8
                    AS monthly_products_cost,
                  COALESCE(history.rent_revenue, 0)::text AS rent_revenue
           FROM all_buildings building
           LEFT JOIN (
             SELECT building_id, SUM(rent_revenue) AS rent_revenue
             FROM residence_rent_history
             WHERE day BETWEEN $2::date - ($4::integer - 1) AND $2::date
             GROUP BY building_id
           ) history ON history.building_id = building.id
           LEFT JOIN LATERAL (
             SELECT SUM(assignments.count * workplace.wage)::float8 AS total
             FROM job_assignments assignments
             JOIN all_buildings workplace ON workplace.id = assignments.workplace_id
             WHERE assignments.residence_id = building.id
           ) payroll ON TRUE
           LEFT JOIN LATERAL (
             WITH product_costs AS (
               SELECT product_id,
                      (SUM(quantity) FILTER (WHERE consumers IS NOT NULL)
                        / NULLIF(SUM(consumers), 0))
                        * (SUM(spent) FILTER (WHERE consumers IS NOT NULL)
                          / NULLIF(SUM(quantity) FILTER (WHERE consumers IS NOT NULL), 0))
                        AS contribution
               FROM residence_consumption
               WHERE building_id = building.id
                 AND day >= $2::date - 30
                 AND day < $2::date
               GROUP BY product_id
             )
             SELECT SUM(contribution)::float8 AS monthly_products_cost
             FROM product_costs
           ) product_totals ON TRUE
           WHERE building.created_by = $1
             AND building.building_type = ANY($3::text[])
             AND ($5::uuid IS NULL OR building.city_id = $5)
           ORDER BY building.building_type, building.building_number`,
          [userId, day, RESIDENCE_BUILDING_TYPES, periodDays, cityId],
        ),
        pool.query<{
          id: string;
          building_type: ResidenceType;
          selected_stock_product_id: string | null;
          status: ResidentialBuilding['status'];
          building_number: number;
          tile_x: number;
          tile_y: number;
          desired_workers: number;
          fixed_desired_workers: number;
          desired_workers_by_work_points: boolean;
          desired_work_points_per_day: number;
          max_work_points_enabled: boolean;
          max_work_points_target: number;
          employed: number;
          work_hours_per_day: number;
          wage: string;
          wage_by_technique: boolean;
          wage_per_technique_rate: string;
          average_worker_technique: number | null;
          minimum_worker_technique: number;
          employee_expense: string;
          produced: string;
        }>(
          `SELECT building.id, building.building_type, building.selected_stock_product_id,
                  building.status, building.building_number,
                  building.tile_x, building.tile_y, building.desired_workers,
                  building.fixed_desired_workers, building.desired_workers_by_work_points,
                  building.desired_work_points_per_day, building.max_work_points_enabled,
                  building.max_work_points_target,
                  COALESCE((SELECT SUM(j.count)::int FROM job_assignments j
                            WHERE j.workplace_id = building.id), 0) AS employed,
                  building.work_hours_per_day, building.wage, building.wage_by_technique,
                  building.wage_per_technique_rate,
                  ${AVERAGE_WORKER_TECHNIQUE_SQL('building.id')} AS average_worker_technique,
                  building.minimum_worker_technique,
                  COALESCE(payroll.employee_expense, 0)::text AS employee_expense,
                  COALESCE(production.produced, 0)::text AS produced
           FROM all_buildings building
           LEFT JOIN (
             SELECT building_id, SUM(employee_expense) AS employee_expense
             FROM building_payroll_history
             WHERE day BETWEEN $2::date - ($4::integer - 1) AND $2::date
             GROUP BY building_id
           ) payroll ON payroll.building_id = building.id
           LEFT JOIN (
             SELECT building_id, SUM(produced) AS produced
             FROM production_history
             WHERE day BETWEEN $2::date - ($4::integer - 1) AND $2::date
             GROUP BY building_id
           ) production ON production.building_id = building.id
           WHERE building.created_by = $1
             AND building.building_type = ANY($3::text[])
             AND ($5::uuid IS NULL OR building.city_id = $5)
           ORDER BY building.building_type, building.building_number`,
          [userId, day, PRODUCTION_BUILDING_TYPES, periodDays, cityId],
        ),
        pool.query<{
          id: string;
          building_type: ResidenceType;
          status: ResidentialBuilding['status'];
          building_number: number;
          tile_x: number;
          tile_y: number;
          desired_workers: number;
          fixed_desired_workers: number;
          desired_workers_by_work_points: boolean;
          desired_work_points_per_day: number;
          max_work_points_enabled: boolean;
          max_work_points_target: number;
          employed: number;
          work_hours_per_day: number;
          wage: string;
          wage_by_technique: boolean;
          wage_per_technique_rate: string;
          average_worker_technique: number | null;
          minimum_worker_technique: number;
          stock: number;
          work_points: string;
          active_days: number;
          produced: string;
          efficiency: number | null;
          efficiency_day: string | null;
          crop_phase: Crop['phase'] | null;
          crop_planted_day: string | null;
          crop_ratio_sum: number;
          crop_days: number;
          crop_yield: number;
          crop_harvested: number;
          farm_auto_planting_enabled: boolean;
          farm_auto_planting_months: number[];
          farm_planting_workers: number;
          farm_planting_workers_by_work_points: boolean;
          farm_planting_work_points_per_day: number;
          farm_harvest_workers: number;
          farm_harvest_workers_by_work_points: boolean;
          farm_harvest_work_points_per_day: number;
          farm_harvest_workers_by_end_date: boolean;
          farm_harvest_deadline_months: number[];
        }>(
          `SELECT building.id, building.building_type, building.status, building.building_number,
                  building.tile_x, building.tile_y, building.desired_workers,
                  building.fixed_desired_workers, building.desired_workers_by_work_points,
                  building.desired_work_points_per_day, building.max_work_points_enabled,
                  building.max_work_points_target,
                  COALESCE((SELECT SUM(j.count)::int FROM job_assignments j
                            WHERE j.workplace_id = building.id), 0) AS employed,
                  building.work_hours_per_day, building.wage, building.wage_by_technique,
                  building.wage_per_technique_rate,
                  ${AVERAGE_WORKER_TECHNIQUE_SQL('building.id')} AS average_worker_technique,
                  building.minimum_worker_technique, building.stock,
                  COALESCE(history.work_points, 0)::text AS work_points,
                  COALESCE(history.active_days, 0)::int AS active_days,
                  COALESCE(history.produced, 0)::text AS produced,
                  latest.efficiency, latest.efficiency_day,
                  building.crop_phase,
                  to_char(building.crop_planted_day, 'YYYY-MM-DD') AS crop_planted_day,
                  building.crop_ratio_sum, building.crop_days, building.crop_yield, building.crop_harvested,
                  building.farm_auto_planting_enabled, building.farm_auto_planting_months,
                  building.farm_planting_workers, building.farm_planting_workers_by_work_points,
                  building.farm_planting_work_points_per_day,
                  building.farm_harvest_workers, building.farm_harvest_workers_by_work_points,
                  building.farm_harvest_work_points_per_day,
                  building.farm_harvest_workers_by_end_date,
                  building.farm_harvest_deadline_months
           FROM all_buildings building
           LEFT JOIN LATERAL (
             SELECT SUM(work_points) AS work_points,
                    COUNT(*)::int AS active_days,
                    SUM(produced) AS produced
             FROM production_history
             WHERE building_id = building.id
               AND day BETWEEN $2::date - ($4::integer - 1) AND $2::date
           ) history ON TRUE
           LEFT JOIN LATERAL (
             SELECT efficiency, to_char(day, 'YYYY-MM-DD') AS efficiency_day
             FROM production_history
             WHERE building_id = building.id
             ORDER BY day DESC
             LIMIT 1
           ) latest ON TRUE
           WHERE building.created_by = $1
             AND building.building_type = ANY($3::text[])
             AND ($5::uuid IS NULL OR building.city_id = $5)
           ORDER BY building.building_type, building.building_number`,
          [userId, day, FARM_BUILDING_TYPES, periodDays, cityId],
        ),
        pool.query<{ revenue: string; expenses: string }>(
          `SELECT COALESCE(SUM(parts.revenue), 0)::text AS revenue,
                  COALESCE(SUM(parts.expenses), 0)::text AS expenses
           FROM (
             SELECT COALESCE(SUM(history.units_sold::bigint * history.sale_price), 0) AS revenue,
                    COALESCE(SUM(history.product_expense), 0) AS expenses
             FROM commerce_history history
             JOIN all_buildings building ON building.id = history.building_id
             WHERE building.created_by = $1 AND history.day BETWEEN $2::date AND $3::date
               AND ($4::uuid IS NULL OR building.city_id = $4)
             UNION ALL
             SELECT COALESCE(SUM(history.rent_revenue), 0), 0
             FROM residence_rent_history history
             JOIN all_buildings building ON building.id = history.building_id
             WHERE building.created_by = $1 AND history.day BETWEEN $2::date AND $3::date
               AND ($4::uuid IS NULL OR building.city_id = $4)
             UNION ALL
             SELECT COALESCE(SUM(history.quantity::bigint * history.unit_price)
                         FILTER (WHERE seller.id IS NOT NULL
                           AND ($4::uuid IS NULL OR seller.city_id = $4)), 0),
                    COALESCE(SUM(history.quantity::bigint * history.unit_price)
                         FILTER (WHERE buyer.id IS NOT NULL
                           AND ($4::uuid IS NULL OR buyer.city_id = $4)), 0)
             FROM warehouse_trade_history history
             LEFT JOIN all_buildings buyer
               ON buyer.id = history.buyer_id AND buyer.created_by = $1
             LEFT JOIN all_buildings seller
               ON seller.id = history.seller_id AND seller.created_by = $1
             WHERE history.day BETWEEN $2::date AND $3::date
               AND (
                 (buyer.id IS NOT NULL AND ($4::uuid IS NULL OR buyer.city_id = $4))
                 OR (seller.id IS NOT NULL AND ($4::uuid IS NULL OR seller.city_id = $4))
               )
             UNION ALL
             SELECT 0, COALESCE(SUM(history.employee_expense), 0)
             FROM building_payroll_history history
             JOIN all_buildings building ON building.id = history.building_id
             WHERE building.created_by = $1 AND history.day BETWEEN $2::date AND $3::date
               AND ($4::uuid IS NULL OR building.city_id = $4)
           ) AS parts`,
          [userId, weekRange.startDay, weekRange.endDay, cityId],
        ),
        pool.query<{ employees: string }>(
          `SELECT COALESCE(SUM(assignment.count), 0)::text AS employees
           FROM job_assignments assignment
           JOIN all_buildings workplace ON workplace.id = assignment.workplace_id
           WHERE workplace.created_by = $1
             AND ($2::uuid IS NULL OR workplace.city_id = $2)`,
          [userId, cityId],
        ),
        pool.query<{
          building_type: ResidenceType;
          selected_stock_product_id: string | null;
          stock: number;
          tool_stock: number;
          wood_stock: number;
          iron_stock: number;
          charcoal_stock: number;
          sugarcane_stock: number;
        }>(
          `SELECT building_type, selected_stock_product_id, stock, tool_stock, wood_stock, iron_stock,
                  charcoal_stock, sugarcane_stock
           FROM all_buildings
           WHERE created_by = $1
             AND ($2::uuid IS NULL OR city_id = $2)`,
          [userId, cityId],
        ),
        pool.query<{ product_id: string; quantity: string }>(
          `SELECT stock.product_id, SUM(stock.quantity)::text AS quantity
           FROM warehouse_stock stock
           JOIN all_buildings building ON building.id = stock.building_id
           WHERE building.created_by = $1
             AND ($2::uuid IS NULL OR building.city_id = $2)
           GROUP BY stock.product_id`,
          [userId, cityId],
        ),
        pool.query<{ product_id: string; quantity: string }>(
          `SELECT stock.product_id, SUM(stock.quantity)::text AS quantity
           FROM building_input_stock stock
           JOIN all_buildings building ON building.id = stock.building_id
           WHERE building.created_by = $1
             AND ($2::uuid IS NULL OR building.city_id = $2)
           GROUP BY stock.product_id`,
          [userId, cityId],
        ),
        pool.query<{ product_id: string; average_price: string }>(
          `SELECT settings.product_id, AVG(settings.price)::text AS average_price
           FROM warehouse_product_settings settings
           JOIN all_buildings building ON building.id = settings.building_id
           WHERE settings.mode = 'sell' AND settings.price > 0
             AND ($1::uuid IS NULL OR building.city_id = $1)
           GROUP BY settings.product_id`,
          [cityId],
        ),
        pool.query<{
          id: string;
          building_type: ResidenceType;
          building_number: number;
          tile_x: number;
          tile_y: number;
          school_cycle_active: boolean;
          students: number;
          average_student_qualification: number | null;
          teachers: number;
          average_teacher_qualification: number | null;
          employee_expense: string;
          tuition_revenue: string;
        }>(
          `SELECT building.id, building.building_type, building.building_number,
                  building.tile_x, building.tile_y, building.school_cycle_active,
                  student_summary.students,
                  student_summary.average_qualification AS average_student_qualification,
                  COALESCE(teacher_summary.teachers, 0)::int AS teachers,
                  ${AVERAGE_WORKER_TECHNIQUE_SQL('building.id')} AS average_teacher_qualification,
                  COALESCE(payroll.employee_expense, 0)::text AS employee_expense,
                  COALESCE(history.tuition_revenue, 0)::text AS tuition_revenue
           FROM all_buildings building
           LEFT JOIN LATERAL (
             SELECT COALESCE(SUM(progress.students), 0)::int AS students,
                    SUM(progress.students * progress.average_qualification)::float8 /
                      NULLIF(SUM(progress.students), 0) AS average_qualification
             FROM school_student_progress progress
             WHERE progress.school_id = building.id
           ) student_summary ON TRUE
           LEFT JOIN LATERAL (
             SELECT COALESCE(SUM(assignment.count), 0)::int AS teachers
             FROM job_assignments assignment
             WHERE assignment.workplace_id = building.id
           ) teacher_summary ON TRUE
           LEFT JOIN LATERAL (
             SELECT SUM(payroll.employee_expense) AS employee_expense
             FROM building_payroll_history payroll
             WHERE payroll.building_id = building.id
               AND payroll.day BETWEEN $3::date - ($4::integer - 1) AND $3::date
           ) payroll ON TRUE
           LEFT JOIN LATERAL (
             SELECT SUM(history.fee_revenue) AS tuition_revenue
             FROM school_daily_history history
             WHERE history.school_id = building.id
               AND history.day BETWEEN $3::date - ($4::integer - 1) AND $3::date
           ) history ON TRUE
           WHERE building.created_by = $1
             AND building.building_type = ANY($2::text[])
             AND ($5::uuid IS NULL OR building.city_id = $5)
           ORDER BY building.building_type, building.building_number`,
          [userId, SCHOOL_TYPES, day, periodDays, cityId],
        ),
        pool.query<{ immigrants_received: number }>(
          `SELECT immigrants_received
           FROM player_wallets
           WHERE user_id = $1`,
          [userId],
        ),
      ]);

      const completedResidenceRows = residenceResult.rows.filter(
        (row) => row.status === 'completed',
      );
      const residenceBenefits = new Map<string, ReturnType<typeof calculateResidenceBenefit>>();
      if (completedResidenceRows.length > 0) {
        const [cityResidenceResult, workplaceResult] = await Promise.all([
          pool.query<{
            id: string;
            created_by: string;
            city_id: string;
            building_type: ResidenceType;
            tile_x: number;
            tile_y: number;
            occupants: number;
            employed: number;
            payroll: number;
          }>(
            `SELECT home.id, home.created_by, home.city_id, home.building_type, home.tile_x, home.tile_y,
                    home.occupants,
                    COALESCE(SUM(assignments.count), 0)::int AS employed,
                    COALESCE(SUM(assignments.count * workplace.wage), 0)::float8 AS payroll
             FROM all_buildings home
             LEFT JOIN job_assignments assignments ON assignments.residence_id = home.id
             LEFT JOIN all_buildings workplace ON workplace.id = assignments.workplace_id
             WHERE home.city_id IN (
               SELECT own.city_id FROM all_buildings own
               WHERE own.created_by = $1 AND own.building_type = ANY($2::text[])
             )
               AND home.status = 'completed'
               AND home.building_type = ANY($2::text[])
                 AND ($3::uuid IS NULL OR home.city_id = $3)
             GROUP BY home.id`,
            [userId, RESIDENCE_BUILDING_TYPES, cityId],
          ),
          pool.query<{
            city_id: string;
            building_type: ResidenceType;
            tile_x: number;
            tile_y: number;
            wage: number;
            desired_workers: number;
            status: ResidentialBuilding['status'];
            employed: number;
          }>(
            `SELECT workplace.city_id, workplace.building_type, workplace.tile_x,
                    workplace.tile_y, workplace.wage, workplace.desired_workers,
                    workplace.status, COALESCE(SUM(assignment.count), 0)::int AS employed
             FROM all_buildings workplace
             LEFT JOIN job_assignments assignment ON assignment.workplace_id = workplace.id
             WHERE workplace.city_id IN (
               SELECT own.city_id FROM all_buildings own
               WHERE own.created_by = $1 AND own.building_type = ANY($2::text[])
             )
                 AND ($3::uuid IS NULL OR workplace.city_id = $3)
               AND (
                 workplace.building_type <> ALL($2::text[])
                 OR workplace.status = 'under_construction'
               )
             GROUP BY workplace.id`,
            [userId, RESIDENCE_BUILDING_TYPES, cityId],
          ),
        ]);
        const patrimonyClient = await pool.connect();
        let ownerPatrimonies: Map<string, number>;
        try {
          ownerPatrimonies = await getPlayerTotalPatrimonies(
            patrimonyClient,
            cityResidenceResult.rows.map((home) => home.created_by),
          );
        } finally {
          patrimonyClient.release();
        }
        const residenceCandidates: ResidenceIncomeAppealCandidate[] =
          cityResidenceResult.rows.map((home) => {
            const definition = RESIDENCES[home.building_type];
            return {
              id: home.id,
              cityId: home.city_id,
              type: home.building_type,
              x: home.tile_x + definition.width / 2,
              y: home.tile_y + definition.height / 2,
              occupants: home.occupants,
              employed: home.employed,
              capacity: definition.capacity,
              salaryAverage: home.employed > 0 ? home.payroll / home.employed : 0,
              ownerPatrimony: getPlayerTotalPatrimony(ownerPatrimonies, home.created_by),
              constructionAppeal: definition.localAppeal,
            };
          });
        const candidatesById = new Map(
          residenceCandidates.map((candidate) => [candidate.id, candidate]),
        );
        const benefitTargets: ResidenceBenefitTarget[] = completedResidenceRows.map((row) => {
          const candidate = candidatesById.get(row.id);
          if (!candidate) {
            throw new Error(`Não foi possível carregar os dados da residência ${row.id}.`);
          }
          return {
            ...candidate,
            rent: Number(row.rent),
            monthlyProductsCost: Number(row.monthly_products_cost),
            dailyIncome: Number(row.daily_income),
          };
        });
        const employmentOffers: ResidenceEmploymentOffer[] = workplaceResult.rows.flatMap(
          (workplace) => {
            const desiredWorkers = Math.min(
              workplace.desired_workers,
              getMaxDesiredWorkers(workplace.building_type, workplace.status),
            );
            const vacancies = Math.max(0, desiredWorkers - workplace.employed);
            return vacancies > 0
              ? [{
                  cityId: workplace.city_id,
                  type: workplace.building_type,
                  x: workplace.tile_x,
                  y: workplace.tile_y,
                  wage: workplace.wage,
                  vacancies,
                }]
              : [];
          },
        );
        for (const [residenceId, calculation] of calculateResidenceBenefits(
          residenceCandidates,
          employmentOffers,
          benefitTargets,
        )) {
          residenceBenefits.set(residenceId, calculation);
        }
      }

      const marketPrices = new Map(
        marketPriceResult.rows.map((row) => [row.product_id, Number(row.average_price)]),
      );
      const inventoryQuantities = new Map<string, number>();
      const addInventory = (productId: string | undefined, quantity: number): void => {
        if (!productId || quantity <= 0) return;
        inventoryQuantities.set(productId, (inventoryQuantities.get(productId) ?? 0) + quantity);
      };
      for (const row of inventoryWarehouseResult.rows) {
        addInventory(row.product_id, Number(row.quantity));
      }
      for (const row of inventoryInputResult.rows) {
        addInventory(row.product_id, Number(row.quantity));
      }
      for (const row of assetBuildingsResult.rows) {
        addInventory(
          getSelectedOutputProductId(
            row.building_type,
            row.selected_stock_product_id,
          ) ?? undefined,
          row.stock,
        );
        addInventory('tools', row.tool_stock);
        addInventory('wood', row.wood_stock);
        addInventory('iron', row.iron_stock);
        addInventory('charcoal', row.charcoal_stock);
        addInventory('sugarcane', row.sugarcane_stock);
      }
      const productCosts = new Map(
        productCostResult.rows.map((row) => [row.product_id, Number(row.unit_cost)]),
      );
      const companyValue = roundCurrency(
        assetBuildingsResult.rows.reduce((total, row) => {
          return total + estimateConstructionMaterialValue(
            RESIDENCES[row.building_type].cost,
            productCosts,
            marketPrices,
          );
        }, 0),
      );
      const inventoryValue = estimateInventoryValue(
        inventoryQuantities,
        productCosts,
        marketPrices,
      );
      const weeklyRevenue = Number(weeklyFinanceResult.rows[0]?.revenue ?? 0);
      const weeklyExpenses = Number(weeklyFinanceResult.rows[0]?.expenses ?? 0);
      const productFlows = new Map(
        productFlowResult.rows.map((row) => [row.product_id, row]),
      );
      const shopSalesAndLoss = getShopSalesAndLossByProduct(
        shopResult.rows.map((row) => ({
          type: row.building_type,
          unitsSold: Number(row.units_sold),
          unitsLost: Number(row.units_lost),
        })),
      );
      const additionalStockLosses = getAccountingStockLossByProduct(
        stockLossResult.rows.map((row) => ({
          productId: row.product_id,
          location: row.location,
          unitsLost: Number(row.units_lost),
        })),
      );
      const productCostBreakdowns = await getAccountingProductCostBreakdowns(
        userId,
        productCostResult.rows.map((row) => ({
          productId: row.product_id,
          updatedDay: row.updated_day,
          openingStockQuantity: row.opening_stock_quantity,
        })),
      );
      const productSummaries = PRODUCTS.map((product) => {
        const flow = productFlows.get(product.id);
        const shopFlow = shopSalesAndLoss.get(product.id);
        const stockLoss = additionalStockLosses.get(product.id);
        const residentialConsumption = Number(flow?.residential_consumption ?? 0);
        const productionInputConsumption = Number(flow?.production_input_consumption ?? 0);
        return {
          productId: product.id,
          stockQuantity: inventoryQuantities.get(product.id) ?? 0,
          producedQuantity: Number(flow?.produced_quantity ?? 0),
          importedQuantity: Number(flow?.imported_quantity ?? 0),
          exportedQuantity: Number(flow?.exported_quantity ?? 0),
          shopSalesQuantity: shopFlow?.soldQuantity ?? 0,
          shopStockLossQuantity:
            (shopFlow?.lostQuantity ?? 0) + (stockLoss?.shopQuantity ?? 0),
          warehouseStockLossQuantity: stockLoss?.warehouseQuantity ?? 0,
          otherStockLossQuantity: stockLoss?.otherQuantity ?? 0,
          consumedQuantity: residentialConsumption + productionInputConsumption,
          residentialConsumption,
          productionInputConsumption,
          unitCostEstimate: productCosts.get(product.id) ?? null,
          unitCostBreakdown: productCostBreakdowns.get(product.id) ?? null,
        };
      });
      const products = productResult.rows.map((row) => {
        const purchaseExpense = Number(row.purchase_expense);
        const salesRevenue = Number(row.sales_revenue);
        return {
          productId: row.product_id,
          boughtQuantity: Number(row.bought_quantity),
          purchaseExpense,
          soldQuantity: Number(row.sold_quantity),
          salesRevenue,
          profitLoss: roundCurrency(salesRevenue - purchaseExpense),
        };
      });
      const propertyClient = await pool.connect();
      let propertySnapshot: PlayerPropertySnapshot;
      let latestAnnualTax: AnnualTaxSettlementView | null = null;
      let annualTaxForecast: AccountingAnnualTaxForecast | null = null;
      let municipalAccounting: AccountingMunicipalSummary | null = null;
      try {
        propertySnapshot = await getPlayerPropertySnapshot(propertyClient, userId);
        if (municipalityCityId) {
          municipalAccounting = await getMunicipalAccountingSummary(
            propertyClient,
            municipalityCityId,
            weekRange.startDay,
            weekRange.endDay,
            clockRows[0].year,
          );
        } else {
          latestAnnualTax = await getLatestAnnualTaxSettlement(propertyClient, userId);
          const previousYearProfit = await getAnnualProfit(
            propertyClient,
            userId,
            clockRows[0].year,
          );
          const baseTaxes = calculateAnnualTaxes({
            walletBalance: propertySnapshot.walletBalance,
            ownedTiles: propertySnapshot.ownedTiles,
            previousYearProfit,
          });
          const positivePatrimonyExists = propertySnapshot.cities.some((city) => city.patrimony > 0);
          const allocationTargets = propertySnapshot.cities.map((city) => ({
            id: city.cityId,
            weight: positivePatrimonyExists ? Math.max(0, city.patrimony) : city.ownedTiles,
          }));
          const baseTerritoryAllocations = allocateCurrencyByWeight(
            baseTaxes.territoryTax,
            allocationTargets,
          );
          let adjustedTerritoryTax = 0;
          for (const city of propertySnapshot.cities) {
            const { rows: lawRows } = await propertyClient.query<{ municipal_laws: unknown }>(
              'SELECT municipal_laws FROM city_assemblies WHERE id = $1',
              [city.cityId],
            );
            const laws = parseMunicipalLaws(lawRows[0]?.municipal_laws, demandBasicByProduct);
            if (!laws) throw new Error(`As leis municipais de ${city.cityId} são inválidas.`);
            const adjustment = applyMunicipalTerritorialLaw(
              baseTerritoryAllocations.get(city.cityId) ?? 0,
              laws,
            );
            adjustedTerritoryTax = roundCurrency(adjustedTerritoryTax + adjustment.adjustedTerritoryTax);
          }
          const forecastTaxes = {
            ...baseTaxes,
            territoryTax: adjustedTerritoryTax,
            totalTax: roundCurrency(
              baseTaxes.capitalTax + adjustedTerritoryTax + baseTaxes.profitTax,
            ),
          };
          annualTaxForecast = {
            taxYear: clockRows[0].year + 1,
            walletBalance: propertySnapshot.walletBalance,
            ownedTiles: propertySnapshot.ownedTiles,
            previousYearProfit,
            ...forecastTaxes,
          };
        }
      } finally {
        propertyClient.release();
      }
      response.json({
        periodDays,
        weekOffset,
        immigrantsReceived: immigrationResult.rows[0]?.immigrants_received ?? 0,
        patrimony: propertySnapshot,
        annualTax: annualTaxForecast
          ? { latestSettlement: latestAnnualTax, forecast: annualTaxForecast }
          : null,
        municipality: municipalAccounting,
        weeklySummary: {
          ...weekRange,
          revenue: roundCurrency(weeklyRevenue),
          expenses: roundCurrency(weeklyExpenses),
          profitLoss: roundCurrency(weeklyRevenue - weeklyExpenses),
          employees: Number(employeeCountResult.rows[0]?.employees ?? 0),
          companyValue,
          inventoryValue,
        },
        shops: shopResult.rows.map((row) => ({
          id: row.id,
          type: row.building_type,
          status: row.status,
          buildingNumber: row.building_number,
          x: row.tile_x,
          y: row.tile_y,
          employed: row.employed,
          desiredWorkers: row.desired_workers,
          fixedDesiredWorkers: row.fixed_desired_workers,
          desiredWorkersByWorkPoints: row.desired_workers_by_work_points,
          desiredWorkPointsPerDay: row.desired_work_points_per_day,
          maxWorkPointsEnabled: row.max_work_points_enabled,
          maxWorkPointsTarget: row.max_work_points_target,
          workHoursPerDay: row.work_hours_per_day,
          wage: Number(row.wage),
          wageByTechnique: row.wage_by_technique,
          wagePerTechniqueRate: Number(row.wage_per_technique_rate),
          averageWorkerTechnique: row.average_worker_technique,
          minimumWorkerTechnique: row.minimum_worker_technique,
          employeeExpense: Number(row.employee_expense),
          revenue: Number(row.revenue),
          unitsSold: Number(row.units_sold),
          unitsLost: Number(row.units_lost),
          estimatedNetRevenue: calculateEstimatedShopNetRevenue(
            Number(row.revenue),
            Number(row.units_sold),
            Number(row.units_lost),
            getShopProductUnitCostEstimate(row.building_type, productCosts),
            Number(row.employee_expense),
          ),
          price: Number(row.price),
        })),
        residences: residenceResult.rows.map((row) => ({
          id: row.id,
          type: row.building_type,
          buildingNumber: row.building_number,
          x: row.tile_x,
          y: row.tile_y,
          occupants: row.occupants,
          capacity: RESIDENCES[row.building_type].capacity,
          rentRevenue: Number(row.rent_revenue),
          rentPerPerson: Number(row.rent),
          associatedBenefit: residenceBenefits.get(row.id)?.associatedBenefit ?? null,
        })),
        schools: schoolResult.rows.map((row) => ({
          id: row.id,
          type: row.building_type,
          buildingNumber: row.building_number,
          x: row.tile_x,
          y: row.tile_y,
          cycleActive: row.school_cycle_active,
          students: row.students,
          teachers: row.teachers,
          averageStudentQualification: row.average_student_qualification,
          averageTeacherQualification: row.average_teacher_qualification,
          employeeExpense: Number(row.employee_expense),
          tuitionRevenue: Number(row.tuition_revenue),
        })),
        production: productionResult.rows.map((row) => ({
          id: row.id,
          type: row.building_type,
          status: row.status,
          buildingNumber: row.building_number,
          x: row.tile_x,
          y: row.tile_y,
          employed: row.employed,
          desiredWorkers: row.desired_workers,
          fixedDesiredWorkers: row.fixed_desired_workers,
          desiredWorkersByWorkPoints: row.desired_workers_by_work_points,
          desiredWorkPointsPerDay: row.desired_work_points_per_day,
          maxWorkPointsEnabled: row.max_work_points_enabled,
          maxWorkPointsTarget: row.max_work_points_target,
          workHoursPerDay: row.work_hours_per_day,
          wage: Number(row.wage),
          wageByTechnique: row.wage_by_technique,
          wagePerTechniqueRate: Number(row.wage_per_technique_rate),
          averageWorkerTechnique: row.average_worker_technique,
          minimumWorkerTechnique: row.minimum_worker_technique,
          employeeExpense: Number(row.employee_expense),
          produced: Number(row.produced),
          stockProductId: getSelectedOutputProductId(
            row.building_type,
            row.selected_stock_product_id,
          ) ?? null,
        })).sort((first, second) =>
          RESIDENCES[first.type].name.localeCompare(RESIDENCES[second.type].name, 'pt-BR') ||
          first.buildingNumber - second.buildingNumber,
        ),
        farms: farmResult.rows.map((row) => {
          const definition = RESIDENCES[row.building_type];
          if (!definition.stockProductId) {
            throw new Error(`A fazenda ${row.id} não tem um produto de estoque configurado.`);
          }
          const crop =
            row.crop_phase !== null && row.crop_planted_day !== null
              ? {
                  phase: row.crop_phase,
                  plantedDay: row.crop_planted_day,
                  ratioSum: Number(row.crop_ratio_sum),
                  days: row.crop_days,
                  yieldUnits: row.crop_yield,
                  harvested: row.crop_harvested,
                }
              : null;
          return {
            id: row.id,
            type: row.building_type,
            status: row.status,
            buildingNumber: row.building_number,
            x: row.tile_x,
            y: row.tile_y,
            employed: row.employed,
            desiredWorkers: row.desired_workers,
            fixedDesiredWorkers: row.fixed_desired_workers,
            desiredWorkersByWorkPoints: row.desired_workers_by_work_points,
            desiredWorkPointsPerDay: row.desired_work_points_per_day,
            maxWorkPointsEnabled: row.max_work_points_enabled,
            maxWorkPointsTarget: row.max_work_points_target,
            workHoursPerDay: row.work_hours_per_day,
            wage: Number(row.wage),
            wageByTechnique: row.wage_by_technique,
            wagePerTechniqueRate: Number(row.wage_per_technique_rate),
            averageWorkerTechnique: row.average_worker_technique,
            minimumWorkerTechnique: row.minimum_worker_technique,
            stock: row.stock,
            produced: Number(row.produced),
            workPointsGenerated: Number(row.work_points),
            activeDays: row.active_days,
            efficiency: definition.cropRule
              ? crop && crop.days > 0
                ? (crop.ratioSum / crop.days) * 100
                : null
              : row.efficiency !== null && row.efficiency_day !== null
                ? row.efficiency / getDairyFarmEfficiency(Number(row.efficiency_day.slice(5, 7)))
                : row.efficiency,
            stockProductId: definition.stockProductId,
            crop,
            farmAutomation: {
              enabled: row.farm_auto_planting_enabled,
              plantingMonths: row.farm_auto_planting_months,
              plantingWorkers: row.farm_planting_workers,
              plantingWorkersByWorkPoints: row.farm_planting_workers_by_work_points,
              plantingWorkPointsPerDay: row.farm_planting_work_points_per_day,
              harvestWorkers: row.farm_harvest_workers,
              harvestWorkersByWorkPoints: row.farm_harvest_workers_by_work_points,
              harvestWorkPointsPerDay: row.farm_harvest_work_points_per_day,
              harvestWorkersByEndDate: row.farm_harvest_workers_by_end_date,
              harvestDeadlineMonths: row.farm_harvest_deadline_months,
            },
          };
        }).sort((first, second) =>
          RESIDENCES[first.type].name.localeCompare(RESIDENCES[second.type].name, 'pt-BR') ||
          first.buildingNumber - second.buildingNumber,
        ),
        products: productSummaries,
        warehouse: {
          employeeExpense: Number(payrollResult.rows[0]?.employee_expense ?? 0),
          buildings: warehouseBuildingsResult.rows.map((row) => ({
            id: row.id,
            buildingNumber: row.building_number,
            x: row.tile_x,
            y: row.tile_y,
          })),
          products,
        },
      });
    })().catch((error: unknown) => {
      console.error('Não foi possível consultar os dados contábeis:', error);
      response.status(503).json({ error: 'accounting_unavailable' });
    });
  });
  app.get('/api/performance-logs', requireAuth, (request, response) => {
    if (!authenticatedUserIds.get(request)) {
      response.status(401).json({ error: 'unauthorized' });
      return;
    }
    void flushDatabaseQueryTraffic()
      .then(() =>
        Promise.all([
          redis.lRange(PERFORMANCE_LOGS_KEY, 0, PERFORMANCE_LOG_LIMIT - 1),
          getWebSocketTrafficSnapshot(),
          getDatabaseQueryTrafficSnapshot(),
        ]),
      )
      .then(([entries, websocketTraffic, databaseQueryTraffic]) => {
        const logs = entries.map((entry) => JSON.parse(entry) as PerformanceLogRecord);
        response.json({ logs, websocketTraffic, databaseQueryTraffic });
      })
      .catch((error: unknown) => {
        console.error('Não foi possível consultar logs e métricas WebSocket:', error);
        response.status(503).json({ error: 'performance_logs_unavailable' });
      });
  });
  app.get('/api/player/resources', requireAuth, (request, response) => {
    const userId = authenticatedUserIds.get(request);
    const x = Number(request.query.x);
    const y = Number(request.query.y);
    if (!userId) {
      response.status(401).json({ error: 'unauthorized' });
      return;
    }
    if (
      !Number.isInteger(x) ||
      x < 0 ||
      x >= WORLD_CONFIG.width ||
      !Number.isInteger(y) ||
      y < 0 ||
      y >= WORLD_CONFIG.height
    ) {
      response.status(400).json({ error: 'invalid_area' });
      return;
    }
    void pool
      .query<{ wood: number; stone: number; iron: number; steel: number }>(
        `WITH nearby_warehouses AS (
           SELECT warehouse.id
           FROM all_buildings AS warehouse
           WHERE warehouse.building_type IN ('warehouse', 'silo')
             AND warehouse.status = 'completed'
             AND warehouse.created_by = $1
             AND POWER(
                   warehouse.tile_x
                     + CASE warehouse.building_type
                         WHEN 'silo' THEN $4::double precision
                         ELSE $5::double precision
                       END
                     - $2::double precision,
                   2
                 )
               + POWER(
                   warehouse.tile_y
                     + CASE warehouse.building_type
                         WHEN 'silo' THEN $4::double precision
                         ELSE $5::double precision
                       END
                     - $3::double precision,
                   2
                 ) <= $6
         ),
         resources AS (
           SELECT stock.product_id,
                  GREATEST(stock.quantity - COALESCE(reserved.quantity, 0), 0)::int AS quantity
           FROM nearby_warehouses AS warehouse
           JOIN warehouse_stock AS stock ON stock.building_id = warehouse.id
           LEFT JOIN LATERAL (
             SELECT COALESCE(SUM(reservation.quantity), 0)::int AS quantity
             FROM export_import_offer_reservations reservation
             JOIN export_import_offers offer
               ON offer.id = reservation.offer_id
              AND offer.status = 'open' AND offer.remaining_quantity > 0
             WHERE reservation.source_building_id = warehouse.id
               AND offer.product_id = stock.product_id
           ) reserved ON TRUE
           UNION ALL
           SELECT stock.product_id,
                  GREATEST(stock.quantity - COALESCE(reserved.quantity, 0), 0)::int AS quantity
           FROM nearby_warehouses AS warehouse
           JOIN building_warehouse_links AS link ON link.warehouse_id = warehouse.id
           JOIN all_buildings AS galpao
             ON galpao.id = link.building_id
            AND galpao.building_type = 'galpao'
            AND galpao.status = 'completed'
           JOIN building_input_stock AS stock ON stock.building_id = galpao.id
           LEFT JOIN LATERAL (
             SELECT COALESCE(SUM(reservation.quantity), 0)::int AS quantity
             FROM export_import_offer_reservations reservation
             JOIN export_import_offers offer
               ON offer.id = reservation.offer_id
              AND offer.status = 'open' AND offer.remaining_quantity > 0
             WHERE reservation.source_building_id = galpao.id
               AND offer.product_id = stock.product_id
           ) reserved ON TRUE
           WHERE stock.product_id IN ('wood', 'stone', 'iron', 'steel')
         )
         SELECT
           COALESCE(SUM(quantity) FILTER (WHERE product_id = 'wood'), 0)::int AS wood,
           COALESCE(SUM(quantity) FILTER (WHERE product_id = 'stone'), 0)::int AS stone,
           COALESCE(SUM(quantity) FILTER (WHERE product_id = 'iron'), 0)::int AS iron,
           COALESCE(SUM(quantity) FILTER (WHERE product_id = 'steel'), 0)::int AS steel
         FROM resources`,
        [
          userId,
          x,
          y,
          RESIDENCES.silo.width / 2,
          RESIDENCES.warehouse.width / 2,
          LINK_RADIUS * LINK_RADIUS,
        ],
      )
      .then(({ rows }) => response.json(rows[0]))
      .catch((error: unknown) => {
        console.error('Não foi possível consultar os recursos próximos do jogador:', error);
        response.status(503).json({ error: 'resources_unavailable' });
      });
  });
  app.get('/api/cities', requireAuth, (_request, response) => {
    void getCities()
      .then((cities) => response.json(cities))
      .catch((error: unknown) => {
        console.error('Não foi possível consultar as cidades:', error);
        response.status(503).json({ error: 'cities_unavailable' });
      });
  });

  async function getMunicipalLawEstimateData(
    client: PoolClient,
    cityId: string,
    laws: MunicipalLaws,
  ): Promise<MunicipalLawEstimateData> {
    const residenceTypes = Object.values(RESIDENCES)
      .filter((definition) => definition.kind === 'residence')
      .map((definition) => definition.type);
    const { rows } = await client.query<{
      residence_id: string;
      residence_type: ResidenceType;
      occupants: number;
      fixed_income_per_resident: number;
      workplace_type: ResidenceType | null;
      workplace_status: ResidentialBuilding['status'] | null;
      wage: number | null;
      employee_count: number | null;
    }>(
      `SELECT residence.id AS residence_id,
              residence.building_type AS residence_type,
              residence.occupants,
              residence.residence_production_daily_income::float8 AS fixed_income_per_resident,
              workplace.building_type AS workplace_type,
              workplace.status AS workplace_status,
              workplace.wage::float8 AS wage,
              assignment.count AS employee_count
       FROM all_buildings residence
       LEFT JOIN job_assignments assignment ON assignment.residence_id = residence.id
       LEFT JOIN all_buildings workplace ON workplace.id = assignment.workplace_id
       WHERE residence.city_id = $1
         AND residence.status = 'completed'
         AND residence.building_type = ANY($2::text[])
       ORDER BY residence.id, workplace.building_type`,
      [cityId, residenceTypes],
    );
    const grossDailySalaryByCategory = createZeroMunicipalCategoryAmounts();
    const households = new Map<string, MunicipalIncomeEstimateHousehold>();
    let population = 0;
    let employedIncome = 0;
    let employedResidents = 0;
    for (const row of rows) {
      let household = households.get(row.residence_id);
      if (!household) {
        const occupants = row.occupants;
        population += occupants;
        household = {
          occupants,
          fixedDailyIncome: isFixedProductionResidence(row.residence_type)
            ? row.fixed_income_per_resident * occupants
            : 0,
          otherGrossDailyIncome: 0,
          grossDailySalaryByCategory: createZeroMunicipalCategoryAmounts(),
        };
        households.set(row.residence_id, household);
      }
      if (!row.workplace_type) continue;

      const workplaceDefinition = RESIDENCES[row.workplace_type];
      const fixedWorkers =
        workplaceDefinition.fixedResidentWorkers === true &&
        row.workplace_status === 'completed';
      const salary = (row.employee_count ?? 0) * (fixedWorkers ? 0 : (row.wage ?? 0));
      const category = getMunicipalWorkplaceCategory(workplaceDefinition.kind);
      const taxRate = laws.salaryTax.active && category && laws.salaryTax.categories[category]
        ? MUNICIPAL_SALARY_TAX_RATE
        : 0;
      const employees = row.employee_count ?? 0;
      const incomePerEmployee = isFixedProductionResidence(row.residence_type)
        ? row.fixed_income_per_resident
        : roundCurrency((fixedWorkers ? 0 : (row.wage ?? 0)) * (1 - taxRate));
      employedIncome += incomePerEmployee * employees;
      employedResidents += employees;
      if (category) {
        household.grossDailySalaryByCategory[category] += salary;
        grossDailySalaryByCategory[category] += salary;
      } else {
        household.otherGrossDailyIncome += salary;
      }
    }
    const { rows: temporaryWorkerRows } = await client.query<{
      building_type: ResidenceType;
      workplace_status: ResidentialBuilding['status'];
      wage: number;
      employees: number;
    }>(
      `SELECT workplace.building_type, workplace.status AS workplace_status,
              workplace.wage::float8 AS wage,
              SUM(assignment.count)::int AS employees
       FROM job_assignments assignment
       JOIN all_buildings workplace ON workplace.id = assignment.workplace_id
       WHERE assignment.temporary_city_id = $1
         AND workplace.city_id = $1
       GROUP BY workplace.id`,
      [cityId],
    );
    for (const row of temporaryWorkerRows) {
      const workplaceDefinition = RESIDENCES[row.building_type];
      const fixedWorkers =
        workplaceDefinition.fixedResidentWorkers === true &&
        row.workplace_status === 'completed';
      const salary = row.employees * (fixedWorkers ? 0 : row.wage);
      const category = getMunicipalWorkplaceCategory(workplaceDefinition.kind);
      if (category) grossDailySalaryByCategory[category] += salary;
    }
    const { rows: studyingRows } = await client.query<{
      studying_population: number;
      school_i_student_count: number;
    }>(
      `SELECT COALESCE(SUM(progress.students), 0)::int AS studying_population,
              COALESCE(
                SUM(progress.students) FILTER (
                  WHERE school.building_type = 'school_i' AND school.status = 'completed'
                ),
                0
              )::int AS school_i_student_count
       FROM school_student_progress progress
       JOIN all_buildings home ON home.id = progress.residence_id
       JOIN all_buildings school
         ON school.id = progress.school_id
        AND school.school_cycle_active = true
       WHERE home.city_id = $1 AND home.status = 'completed'`,
      [cityId],
    );
    const studyingPopulation = studyingRows[0]?.studying_population ?? 0;
    const schoolIStudentCount = studyingRows[0]?.school_i_student_count ?? 0;
    const averageNetDailySalary = employedResidents > 0
      ? employedIncome / employedResidents
      : 0;

    let territorialExemptionRefundExpense = 0;
    let territorialTaxExtraRevenue = 0;
    const territorialLawBaseTerritoryTaxes: number[] = [];
    const { rows: territoryOwnerRows } = await client.query<{ user_id: string }>(
      `SELECT owner.user_id
       FROM (
         SELECT created_by AS user_id FROM all_buildings
         UNION
         SELECT created_by AS user_id FROM road_tiles
       ) owner
       WHERE NOT EXISTS (
         SELECT 1 FROM municipality_accounts account
         WHERE account.account_id = owner.user_id
       )
       ORDER BY owner.user_id`,
    );
    const { rows: clockRows } = await client.query<{ year: number }>(
      `SELECT EXTRACT(YEAR FROM world_time AT TIME ZONE 'UTC')::int AS year
       FROM world_state WHERE id = 1`,
    );
    const forecastYear = clockRows[0]?.year ?? 1100;
    for (const { user_id: userId } of territoryOwnerRows) {
      const property = await getPlayerPropertySnapshot(client, userId);
      if (!property.cities.some((city) => city.cityId === cityId)) continue;
      const taxes = calculateAnnualTaxes({
        walletBalance: property.walletBalance,
        ownedTiles: property.ownedTiles,
        previousYearProfit: await getAnnualProfit(client, userId, forecastYear),
      });
      const positivePatrimonyExists = property.cities.some((city) => city.patrimony > 0);
      const allocationTargets = property.cities.map((city) => ({
        id: city.cityId,
        weight: positivePatrimonyExists ? Math.max(0, city.patrimony) : city.ownedTiles,
      }));
      const baseTerritoryTax =
        allocateCurrencyByWeight(taxes.territoryTax, allocationTargets).get(cityId) ?? 0;
      territorialLawBaseTerritoryTaxes.push(baseTerritoryTax);
      const adjustment = applyMunicipalTerritorialLaw(baseTerritoryTax, laws);
      territorialExemptionRefundExpense = roundCurrency(
        territorialExemptionRefundExpense + adjustment.refundAmount,
      );
      territorialTaxExtraRevenue = roundCurrency(
        territorialTaxExtraRevenue + adjustment.extraTaxAmount,
      );
    }
    const territorialLawNetEstimate = roundCurrency(
      territorialTaxExtraRevenue - territorialExemptionRefundExpense,
    );

    return {
      grossDailySalaryByCategory,
      incomeSupplementHouseholds: [...households.values()],
      averageNetDailySalary,
      population,
      studyingPopulation,
      schoolIStudentCount,
      studyIncentiveDailyCost: laws.studyIncentive.active
        ? getMunicipalStudyIncentiveDailyCost(
            averageNetDailySalary,
            studyingPopulation,
            laws.studyIncentive.level,
          )
        : 0,
      subsidizedBooksDailyCost: laws.subsidizedChildrenBooks
          ? getMunicipalSubsidizedBooksDailyCost(
              averageNetDailySalary,
              schoolIStudentCount,
            )
          : 0,
      localFestivalActivationCost: getMunicipalLocalFestivalActivationCost(
          averageNetDailySalary,
      ),
      proposalPromulgationCost: getMunicipalLawProposalCost(
        population,
        averageNetDailySalary,
      ),
      foodRestrictionDailyCost: getMunicipalFoodRestrictionDailyCost(
        averageNetDailySalary,
        population,
      ),
      territorialExemptionRefundExpense,
      territorialTaxExtraRevenue,
      territorialLawNetEstimate,
      territorialLawBaseTerritoryTaxes,
    };
  }

  app.get('/api/cities/:id/laws', requireAuth, (request, response) => {
    if (!residenceIdPattern.test(request.params.id)) {
      response.status(400).json({ error: 'invalid_city' });
      return;
    }
    const actorId = authenticatedActorIds.get(request);

    void pool.query<{
      municipal_laws: unknown;
      account_id: string | null;
      treasury_balance: string | null;
    }>(
      `SELECT city.municipal_laws, account.account_id, wallet.balance::text AS treasury_balance
       FROM city_assemblies city
       LEFT JOIN municipality_accounts account ON account.city_id = city.id
       LEFT JOIN player_wallets wallet ON wallet.user_id = account.account_id
       WHERE city.id = $1`,
      [request.params.id],
    ).then(async ({ rows }) => {
      const city = rows[0];
      if (!city) {
        response.status(404).json({ error: 'city_not_found' });
        return;
      }
      if (!city.account_id || city.treasury_balance === null) {
        throw new Error(`A conta ou a carteira municipal de ${request.params.id} não foi encontrada.`);
      }
      const canEdit =
        actorId !== undefined &&
        (await isMasterUser(actorId) ||
          await (async () => {
            const { rows: accountRows } = await pool.query<{ mayor_user_id: string }>(
              'SELECT mayor_user_id FROM municipality_accounts WHERE city_id = $1',
              [request.params.id],
            );
            return accountRows[0]?.mayor_user_id === actorId;
          })());
      const parsedLaws = parseMunicipalLaws(city.municipal_laws, demandBasicByProduct);
      if (!parsedLaws) {
        throw new Error(`As leis municipais de ${request.params.id} estão inválidas no banco de dados.`);
      }
      const estimateClient = await pool.connect();
      try {
        const { rows: worldYearRows } = await estimateClient.query<{
          current_year: number;
          current_day: string;
        }>(
          `SELECT EXTRACT(YEAR FROM world_time AT TIME ZONE 'UTC')::int AS current_year,
                  to_char(world_time AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS current_day
           FROM world_state WHERE id = 1`,
        );
        const currentYear = worldYearRows[0]?.current_year;
        const currentDay = worldYearRows[0]?.current_day;
        if (currentYear === undefined) throw new Error('O relógio global não está inicializado.');
        if (currentDay === undefined) throw new Error('O dia do relógio global não está inicializado.');
        const laws = expireMunicipalLaws(parsedLaws, currentYear, currentDay);
        const estimates = await getMunicipalLawEstimateData(
          estimateClient,
          request.params.id,
          laws,
        );
        let lawProposal: {
          id: string;
          startYear: number;
          endYear: number;
          description: string[];
          favorableVotes: number;
          opposingVotes: number;
          canVote: boolean;
          hasVoted: boolean;
          currentVote: 'favor' | 'oppose' | null;
          proposalCost: number;
        } | null = null;
        let canVoteForLaw = false;
        if (actorId) {
          const { rows: proposalRows } = await estimateClient.query<{
            id: string;
            start_year: number;
            end_year: number;
            proposed_laws: unknown;
            proposal_cost: string;
          }>(
            `SELECT id, start_year, end_year, proposed_laws, proposal_cost::text
             FROM municipal_law_proposals
             WHERE city_id = $1 AND status = 'voting'
             LIMIT 1`,
            [request.params.id],
          );
          const proposal = proposalRows[0];
          if (proposal) {
            const { rows: proposalVoteRows } = await estimateClient.query<{
              voter_user_id: string;
              position: 'favor' | 'oppose';
              vote_weight: number;
            }>(
              `SELECT voter_user_id, position, vote_weight
               FROM municipal_law_votes
               WHERE proposal_id = $1`,
              [proposal.id],
            );
            let favorableVotes = 0;
            let opposingVotes = 0;
            let currentVote: 'favor' | 'oppose' | null = null;
            for (const vote of proposalVoteRows) {
              if (vote.position === 'favor') favorableVotes += vote.vote_weight;
              else opposingVotes += vote.vote_weight;
              if (vote.voter_user_id === actorId) currentVote = vote.position;
            }
            const lawEligibilityClient = await pool.connect();
            try {
              canVoteForLaw = await canPlayerVoteForMunicipalLaw(
                lawEligibilityClient,
                actorId,
                request.params.id,
              );
            } finally {
              lawEligibilityClient.release();
            }
            lawProposal = {
              id: proposal.id,
              startYear: proposal.start_year,
              endYear: proposal.end_year,
              description: (() => {
                const proposed = parseMunicipalLaws(proposal.proposed_laws, demandBasicByProduct);
                return proposed ? describeMunicipalLawChanges(laws, proposed) : [];
              })(),
              favorableVotes,
              opposingVotes,
              canVote: canVoteForLaw && currentVote === null,
              hasVoted: currentVote !== null,
              currentVote,
              proposalCost: Number(proposal.proposal_cost),
            };
          }
        }
        const { rows: festivalCooldownRows } = await estimateClient.query<{
          next_proposal_year: number | null;
        }>(
          `SELECT (MAX(start_year) + $2)::int AS next_proposal_year
           FROM municipal_law_proposals
           WHERE city_id = $1 AND local_festival_activation = true`,
          [request.params.id, MUNICIPAL_LOCAL_FESTIVAL_COOLDOWN_YEARS],
        );
        response.json({
          laws,
          canEdit,
          baseDemandByProduct: Object.fromEntries(
            BASIC_BASKET_PRODUCT_IDS.map((productId) => [
              productId,
              demandBasicByProduct.get(productId),
            ]),
          ),
          treasuryBalance: Number(city.treasury_balance),
          estimates,
          currentYear,
          currentDay,
          festivalNextProposalYear: festivalCooldownRows[0]?.next_proposal_year ?? null,
          lawProposal,
        });
      } finally {
        estimateClient.release();
      }
    }).catch((error: unknown) => {
      console.error('Não foi possível carregar as leis municipais:', error);
      if (!response.headersSent) {
        response.status(503).json({ error: 'municipal_laws_unavailable' });
      }
    });
  });
  app.get('/api/cities/:id/import-export-tariffs', requireAuth, (request, response) => {
    if (!residenceIdPattern.test(request.params.id)) {
      response.status(400).json({ error: 'invalid_city' });
      return;
    }
    void pool.query<{ import_export_tariffs: unknown }>(
      'SELECT import_export_tariffs FROM city_assemblies WHERE id = $1',
      [request.params.id],
    ).then(({ rows }) => {
      const city = rows[0];
      if (!city) {
        response.status(404).json({ error: 'city_not_found' });
        return;
      }
      const tariffs = parseImportExportTariffs(city.import_export_tariffs);
      if (!tariffs) throw new Error(`As tarifas de ${request.params.id} estão inválidas.`);
      response.json({ tariffs });
    }).catch((error: unknown) => {
      console.error('Não foi possível carregar as tarifas municipais:', error);
      if (!response.headersSent) response.status(503).json({ error: 'import_export_tariffs_unavailable' });
    });
  });
  app.put(
    '/api/cities/:id/import-export-tariffs',
    requireAuth,
    requireCityAdministrator(),
    (request, response) => {
      if (!residenceIdPattern.test(request.params.id)) {
        response.status(400).json({ error: 'invalid_city' });
        return;
      }
      const tariffs = parseImportExportTariffs(request.body?.tariffs);
      if (!tariffs) {
        response.status(400).json({ error: 'invalid_import_export_tariffs' });
        return;
      }
      void (async () => {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
          const { rowCount } = await client.query(
            `UPDATE city_assemblies
             SET import_export_tariffs = $2::jsonb
             WHERE id = $1`,
            [request.params.id, JSON.stringify(tariffs)],
          );
          if (rowCount !== 1) {
            await client.query('ROLLBACK');
            response.status(404).json({ error: 'city_not_found' });
            return;
          }
          await client.query('COMMIT');
          response.json({ tariffs });
        } catch (error: unknown) {
          await client.query('ROLLBACK').catch((rollbackError: unknown) => {
            console.error('Não foi possível reverter as tarifas municipais:', rollbackError);
          });
          throw error;
        } finally {
          client.release();
        }
      })().catch((error: unknown) => {
        console.error('Não foi possível salvar as tarifas municipais:', error);
        if (!response.headersSent) response.status(503).json({ error: 'import_export_tariffs_unavailable' });
      });
    },
  );

  app.put('/api/cities/:id/laws', requireAuth, requireCityAdministrator(), (request, response) => {
    if (!residenceIdPattern.test(request.params.id)) {
      response.status(400).json({ error: 'invalid_city' });
      return;
    }
    const laws = parseMunicipalLaws(request.body?.laws, demandBasicByProduct);
    if (!laws) {
      response.status(400).json({ error: 'invalid_municipal_laws' });
      return;
    }

    void (async () => {
      await advanceMunicipalLawProposalsThroughCurrentYear();
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
        const { rows: cityRows } = await client.query<{
          id: string;
          municipal_laws: unknown;
        }>(
          'SELECT id, municipal_laws FROM city_assemblies WHERE id = $1',
          [request.params.id],
        );
        if (!cityRows[0]) {
          await client.query('ROLLBACK');
          response.status(404).json({ error: 'city_not_found' });
          return;
        }
        let currentLaws = parseMunicipalLaws(cityRows[0].municipal_laws, demandBasicByProduct);
        if (!currentLaws) throw new Error(`As leis municipais atuais de ${request.params.id} são inválidas.`);
        const { rows: activeProposals } = await client.query<{ id: string }>(
          `SELECT id FROM municipal_law_proposals
           WHERE city_id = $1 AND status = 'voting'
           LIMIT 1`,
          [request.params.id],
        );
        if (activeProposals[0]) {
          await client.query('ROLLBACK');
          response.status(409).json({ error: 'law_vote_in_progress' });
          return;
        }
        const { rows: worldRows } = await client.query<{
          current_year: number;
          current_day: string;
        }>(
          `SELECT EXTRACT(YEAR FROM world_time AT TIME ZONE 'UTC')::int AS current_year,
                  to_char(world_time AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS current_day
           FROM world_state WHERE id = 1 FOR UPDATE`,
        );
        const currentYear = worldRows[0]?.current_year;
        const currentDay = worldRows[0]?.current_day;
        if (currentYear === undefined) throw new Error('O relógio global não está inicializado.');
        if (currentDay === undefined) throw new Error('O dia do relógio global não está inicializado.');
        const effectiveCurrentLaws = expireMunicipalLaws(
          currentLaws,
          currentYear,
          currentDay,
        );
        if (JSON.stringify(currentLaws) !== JSON.stringify(effectiveCurrentLaws)) {
          await client.query(
            'UPDATE city_assemblies SET municipal_laws = $1::jsonb WHERE id = $2',
            [JSON.stringify(effectiveCurrentLaws), request.params.id],
          );
          currentLaws = effectiveCurrentLaws;
        }
        if (JSON.stringify(currentLaws) === JSON.stringify(laws)) {
          await client.query('COMMIT');
          response.status(409).json({ error: 'law_change_required' });
          return;
        }
        const festivalActivation =
          laws.localFestival.active && !currentLaws.localFestival.active;
        if (
          currentLaws.localFestival.active &&
          (!laws.localFestival.active ||
            laws.localFestival.startsAtDay !== currentLaws.localFestival.startsAtDay ||
            laws.localFestival.endsAtDay !== currentLaws.localFestival.endsAtDay)
        ) {
          await client.query('ROLLBACK');
          response.status(409).json({ error: 'local_festival_cannot_be_changed_while_active' });
          return;
        }
        if (festivalActivation) {
          const { rows: previousFestivalRows } = await client.query<{
            last_proposal_year: number | null;
          }>(
            `SELECT MAX(start_year)::int AS last_proposal_year
             FROM municipal_law_proposals
             WHERE city_id = $1 AND local_festival_activation = true`,
            [request.params.id],
          );
          const lastProposalYear = previousFestivalRows[0]?.last_proposal_year;
          const nextProposalYear = lastProposalYear === null || lastProposalYear === undefined
            ? null
            : lastProposalYear + MUNICIPAL_LOCAL_FESTIVAL_COOLDOWN_YEARS;
          if (nextProposalYear !== null && currentYear < nextProposalYear) {
            await client.query('ROLLBACK');
            response.status(409).json({
              error: 'local_festival_voting_cooldown',
              nextProposalYear,
            });
            return;
          }
        }
        const { rows: accountRows } = await client.query<{ mayor_user_id: string }>(
          'SELECT mayor_user_id FROM municipality_accounts WHERE city_id = $1',
          [request.params.id],
        );
        const mayorUserId = accountRows[0]?.mayor_user_id;
        if (!mayorUserId) throw new Error(`A prefeitura de ${request.params.id} não foi encontrada.`);
        const proposalId = randomUUID();
        await client.query(
          `INSERT INTO municipal_law_proposals
             (id, city_id, proposed_laws, start_year, end_year,
              local_festival_activation, proposal_cost, status)
           VALUES ($1, $2, $3::jsonb, $4, $5, $6, $7, 'voting')`,
          [
            proposalId,
            request.params.id,
            JSON.stringify(laws),
            currentYear,
            currentYear + 1,
            festivalActivation,
            0,
          ],
        );
        await client.query(
          `INSERT INTO municipal_law_votes
             (proposal_id, voter_user_id, position, vote_weight)
           VALUES ($1, $2, 'favor', 2)
           ON CONFLICT (proposal_id, voter_user_id) DO UPDATE
           SET position = 'favor', vote_weight = 2`,
          [proposalId, mayorUserId],
        );
        const { rows: treasuryRows } = await client.query<{
          account_id: string;
          treasury_balance: string;
        }>(
          `SELECT account.account_id, wallet.balance::text AS treasury_balance
           FROM municipality_accounts account
           JOIN player_wallets wallet ON wallet.user_id = account.account_id
           WHERE account.city_id = $1
           FOR UPDATE OF wallet`,
          [request.params.id],
        );
        const treasury = treasuryRows[0];
        if (!treasury) {
          throw new Error(`A carteira municipal de ${request.params.id} não foi encontrada.`);
        }
        const estimates = await getMunicipalLawEstimateData(
          client,
          request.params.id,
          currentLaws,
        );
        const proposalCost = roundCurrency(
          estimates.proposalPromulgationCost +
            (festivalActivation ? estimates.localFestivalActivationCost : 0),
        );
        await client.query(
          'UPDATE municipal_law_proposals SET proposal_cost = $2 WHERE id = $1',
          [proposalId, proposalCost],
        );
        await applyWalletBatch(
          client,
          new Map([[treasury.account_id, proposalCost]]),
          'debit',
        );
        if (proposalCost > 0) {
          await client.query(
            `INSERT INTO municipal_law_finance_history
               (city_id, day, law_proposal_expense)
             VALUES ($1, $2::date, $3)
             ON CONFLICT (city_id, day) DO UPDATE
             SET law_proposal_expense =
                   municipal_law_finance_history.law_proposal_expense + EXCLUDED.law_proposal_expense`,
            [request.params.id, currentDay, proposalCost],
          );
        }
        const { rows: proposalVoteRows } = await client.query<{
          voter_user_id: string;
          position: 'favor' | 'oppose';
          vote_weight: number;
        }>(
          `SELECT voter_user_id, position, vote_weight
           FROM municipal_law_votes
           WHERE proposal_id = $1`,
          [proposalId],
        );
        let favorableVotes = 0;
        let opposingVotes = 0;
        for (const vote of proposalVoteRows) {
          if (vote.position === 'favor') favorableVotes += vote.vote_weight;
          else opposingVotes += vote.vote_weight;
        }
        const actorId = authenticatedActorIds.get(request);
        const actorVote = actorId
          ? proposalVoteRows.find((vote) => vote.voter_user_id === actorId)
          : undefined;
        const { rows: festivalCooldownRows } = await client.query<{
          next_proposal_year: number | null;
        }>(
          `SELECT (MAX(start_year) + $2)::int AS next_proposal_year
           FROM municipal_law_proposals
           WHERE city_id = $1 AND local_festival_activation = true`,
          [request.params.id, MUNICIPAL_LOCAL_FESTIVAL_COOLDOWN_YEARS],
        );
        await client.query('COMMIT');
        response.json({
          laws: currentLaws,
          baseDemandByProduct: Object.fromEntries(
            BASIC_BASKET_PRODUCT_IDS.map((productId) => [
              productId,
              demandBasicByProduct.get(productId),
            ]),
          ),
          treasuryBalance: Number(treasury.treasury_balance) - proposalCost,
          canEdit: true,
          estimates,
          currentYear,
          currentDay,
          festivalNextProposalYear: festivalCooldownRows[0]?.next_proposal_year ?? null,
          lawProposal: {
            id: proposalId,
            startYear: currentYear,
            endYear: currentYear + 1,
            description: describeMunicipalLawChanges(currentLaws, laws),
            favorableVotes,
            opposingVotes,
            canVote: false,
            hasVoted: Boolean(actorVote),
            currentVote: actorVote?.position ?? null,
            proposalCost,
          },
        });
        void publishCities().catch((publishError: unknown) => {
          console.error('A proposta municipal foi salva, mas a atualização das cidades falhou:', publishError);
        });
      } catch (error: unknown) {
        await client.query('ROLLBACK').catch((rollbackError: unknown) => {
          console.error('Não foi possível reverter a gravação das leis municipais:', rollbackError);
        });
        throw error;
      } finally {
        client.release();
      }
    })().catch((error: unknown) => {
      console.error('Não foi possível salvar as leis municipais:', error);
      response.status(503).json({ error: 'municipal_laws_save_unavailable' });
    });
  });
  app.get('/api/cities/:id/residents', requireAuth, (request, response) => {
    if (!residenceIdPattern.test(request.params.id)) {
      response.status(400).json({ error: 'invalid_city' });
      return;
    }

    void (async () => {
      const client = await pool.connect();
      let transactionStarted = false;
      try {
        await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
        transactionStarted = true;
        const { rows: cityRows } = await client.query<{ name: string }>(
          'SELECT name FROM city_assemblies WHERE id = $1',
          [request.params.id],
        );
        const city = cityRows[0];
        if (!city) {
          await client.query('ROLLBACK');
          transactionStarted = false;
          response.status(404).json({ error: 'city_not_found' });
          return;
        }
        const { rows: groupRows } = await client.query<{
          status: ResidentStatus;
          education_level: number;
          people: number;
          average_qualification: number;
        }>(
          `SELECT population.status, population.education_level,
                  SUM(population.people)::int AS people,
                  (SUM(population.people * population.average_qualification)
                    / NULLIF(SUM(population.people), 0))::float8
                    AS average_qualification
           FROM resident_population_groups AS population
           JOIN all_buildings AS home ON home.id = population.residence_id
           WHERE home.city_id = $1 AND home.status = 'completed'
             AND home.building_type = ANY($2::text[])
           GROUP BY population.status, population.education_level`,
          [request.params.id, CITY_RESIDENCE_TYPES],
        );
        const groups: ResidentGroup[] = [];
        for (const status of ['active', 'dependent'] as const) {
          for (let educationLevel = 4; educationLevel >= 0; educationLevel -= 1) {
            const group = groupRows.find(
              (row) =>
                row.status === status &&
                row.education_level === educationLevel,
            );
            groups.push({
              status,
              educationLevel: educationLevel as EducationLevel,
              people: group?.people ?? 0,
              averageQualification: group?.average_qualification ?? 0,
            });
          }
        }
        const { rows: extraordinaryRows } = await client.query<{
          id: string;
          name: string;
          age: number;
          status: ResidentStatus;
          education_level: number;
          qualification: number;
          residence_type: ResidenceType;
          residence_number: number;
          workplace_type: ResidenceType | null;
          workplace_number: number | null;
        }>(
          `SELECT person.id, person.name, person.age, person.status,
                  person.education_level, person.qualification::float8 AS qualification,
                  home.building_type AS residence_type,
                  home.building_number AS residence_number,
                  workplace.building_type AS workplace_type,
                  workplace.building_number AS workplace_number
           FROM extraordinary_residents AS person
           JOIN all_buildings AS home ON home.id = person.residence_id
           LEFT JOIN all_buildings AS workplace ON workplace.id = person.workplace_id
           WHERE person.city_id = $1
           ORDER BY person.qualification DESC, person.name, person.id`,
          [request.params.id],
        );
        const details: MunicipalResidentDetails = {
          groups,
          extraordinaryResidents: extraordinaryRows.map((person) => ({
            id: person.id,
            name: person.name,
            age: person.age,
            status: person.status,
            educationLevel: person.education_level as EducationLevel,
            qualification: person.qualification,
            residence: getResidentialBuildingName(
              person.residence_type,
              person.residence_number,
            ),
            workplace: person.workplace_type && person.workplace_number !== null
              ? getResidentialBuildingName(
                  person.workplace_type,
                  person.workplace_number,
                )
              : null,
          })),
        };
        await client.query('COMMIT');
        transactionStarted = false;
        response.json(details);
      } catch (error: unknown) {
        if (transactionStarted) {
          await client.query('ROLLBACK').catch((rollbackError: unknown) => {
            console.error('Não foi possível reverter a consulta de moradores da cidade:', rollbackError);
          });
        }
        throw error;
      } finally {
        client.release();
      }
    })().catch((error: unknown) => {
      console.error('Não foi possível consultar os moradores da cidade:', error);
      if (!response.headersSent) {
        response.status(503).json({ error: 'city_residents_unavailable' });
      }
    });
  });
  app.get('/api/cities/:id/governance', requireAuth, (request, response) => {
    const actorId = authenticatedActorIds.get(request);
    if (!actorId || !residenceIdPattern.test(request.params.id)) {
      response.status(actorId ? 400 : 401).json({ error: actorId ? 'invalid_city' : 'unauthorized' });
      return;
    }

    void (async () => {
      const { rows: worldRows } = await pool.query<{ current_year: number }>(
        `SELECT EXTRACT(YEAR FROM world_time AT TIME ZONE 'UTC')::int AS current_year
         FROM world_state
         WHERE id = 1`,
      );
      const currentYear = worldRows[0]?.current_year;
      if (currentYear === undefined) throw new Error('O relógio global não está inicializado.');
      await advanceMunicipalMandatesThroughCurrentYear();

      const { rows: accountRows } = await pool.query<{
        mayor_user_id: string;
        mandate_start_year: number;
      }>(
        `SELECT mayor_user_id, mandate_start_year
         FROM municipality_accounts
         WHERE city_id = $1`,
        [request.params.id],
      );
      const account = accountRows[0];
      if (!account) {
        response.status(404).json({ error: 'city_not_found' });
        return;
      }

      const cycle = getMunicipalElectionCycle(currentYear);
      const isMaster = await isMasterUser(actorId);
      const isMayor =
        account.mayor_user_id === actorId &&
        currentYear >= account.mandate_start_year &&
        currentYear < account.mandate_start_year + 4;
      const client = await pool.connect();
      let property: PlayerPropertySnapshot;
      try {
        property = await getPlayerPropertySnapshot(client, actorId);
      } finally {
        client.release();
      }
      const cityPatrimony = property.cities.find(
        (city) => city.cityId === request.params.id,
      )?.patrimony ?? 0;
      const cityPatrimonyShare =
        property.totalPatrimony > 0 ? cityPatrimony / property.totalPatrimony : 0;

      let lawProposal: {
        id: string;
        startYear: number;
        endYear: number;
        description: string[];
        favorableVotes: number;
        opposingVotes: number;
        canVote: boolean;
        hasVoted: boolean;
        currentVote: 'favor' | 'oppose' | null;
      } | null = null;
      let canVoteForLaw = false;
      const { rows: lawProposalRows } = await pool.query<{
        id: string;
        start_year: number;
        end_year: number;
        proposed_laws: unknown;
        municipal_laws: unknown;
      }>(
        `SELECT proposal.id, proposal.start_year, proposal.end_year,
                proposal.proposed_laws, city.municipal_laws
         FROM municipal_law_proposals proposal
         JOIN city_assemblies city ON city.id = proposal.city_id
         WHERE proposal.city_id = $1 AND proposal.status = 'voting'
         LIMIT 1`,
        [request.params.id],
      );
      const lawProposalRow = lawProposalRows[0];
      if (lawProposalRow) {
        const { rows: lawVoteRows } = await pool.query<{
          voter_user_id: string;
          position: 'favor' | 'oppose';
          vote_weight: number;
        }>(
          `SELECT voter_user_id, position, vote_weight
           FROM municipal_law_votes
           WHERE proposal_id = $1`,
          [lawProposalRow.id],
        );
        let favorableVotes = 0;
        let opposingVotes = 0;
        let currentVote: 'favor' | 'oppose' | null = null;
        for (const vote of lawVoteRows) {
          if (vote.position === 'favor') favorableVotes += vote.vote_weight;
          else opposingVotes += vote.vote_weight;
          if (vote.voter_user_id === actorId) currentVote = vote.position;
        }
        const lawEligibilityClient = await pool.connect();
        try {
          canVoteForLaw = await canPlayerVoteForMunicipalLaw(
            lawEligibilityClient,
            actorId,
            request.params.id,
          );
        } finally {
          lawEligibilityClient.release();
        }
        lawProposal = {
          id: lawProposalRow.id,
          startYear: lawProposalRow.start_year,
          endYear: lawProposalRow.end_year,
          description: (() => {
            const current = parseMunicipalLaws(lawProposalRow.municipal_laws, demandBasicByProduct);
            const proposed = parseMunicipalLaws(lawProposalRow.proposed_laws, demandBasicByProduct);
            return current && proposed ? describeMunicipalLawChanges(current, proposed) : [];
          })(),
          favorableVotes,
          opposingVotes,
          canVote: canVoteForLaw && currentVote === null,
          hasVoted: currentVote !== null,
          currentVote,
        };
      }

      const { rows: candidateRows } = await pool.query<{
        id: string;
        candidate_user_id: string;
        registered_at: string;
        votes: number;
      }>(
        `SELECT candidate.id, candidate.candidate_user_id, candidate.registered_at,
                COUNT(vote.voter_user_id)::int AS votes
         FROM municipal_candidates candidate
         LEFT JOIN municipal_votes vote
           ON vote.city_id = candidate.city_id
          AND vote.mandate_start_year = candidate.mandate_start_year
          AND vote.candidate_id = candidate.id
         WHERE candidate.city_id = $1 AND candidate.mandate_start_year = $2
         GROUP BY candidate.id
          ORDER BY candidate.registered_order ASC`,
        [request.params.id, cycle.mandateStartYear],
      );
      const { rows: participationRows } = await pool.query<{
        has_applied: boolean;
        has_voted: boolean;
      }>(
        `SELECT
           EXISTS (
             SELECT 1 FROM municipal_candidates
             WHERE city_id = $1 AND mandate_start_year = $2 AND candidate_user_id = $3
           ) AS has_applied,
           EXISTS (
             SELECT 1 FROM municipal_votes
             WHERE city_id = $1 AND mandate_start_year = $2 AND voter_user_id = $3
           ) AS has_voted`,
        [request.params.id, cycle.mandateStartYear, actorId],
      );
      const userIds = [...new Set([account.mayor_user_id, ...candidateRows.map((row) => row.candidate_user_id)])];
      const { rows: userRows } = await authPool.query<{ id: string; name: string }>(
        `SELECT id::text AS id, name
         FROM "user"
         WHERE id::text = ANY($1::text[])`,
        [userIds],
      );
      const namesByUserId = new Map(userRows.map((user) => [user.id, user.name]));
      const { rows: taxRows } = await pool.query<{
        tax_year: number;
        total_tax: string;
        taxpayer_count: number;
      }>(
        `SELECT tax_year, COALESCE(SUM(total_tax), 0)::text AS total_tax,
                COUNT(DISTINCT user_id)::int AS taxpayer_count
         FROM city_annual_tax_payments
         WHERE city_id = $1
         GROUP BY tax_year
         ORDER BY tax_year DESC`,
        [request.params.id],
      );
      const participation = participationRows[0];
      const hasApplied = participation?.has_applied === true;
      const hasVoted = participation?.has_voted === true;
      const canRun = cycle.phase === 'candidacy' &&
        !hasApplied &&
        canRunForMayor(cityPatrimony, property.totalPatrimony, isMaster);
      const canVote = cycle.phase === 'voting' &&
        !hasVoted &&
        candidateRows.length > 0 &&
        canVoteForMayor(cityPatrimony, property.totalPatrimony);

      response.json({
        currentYear,
        mandateStartYear: account.mandate_start_year,
        mandateYear: currentYear - account.mandate_start_year + 1,
        phase: cycle.phase,
        mayorName: namesByUserId.get(account.mayor_user_id) ?? 'Jogador',
        isMayor,
        canAccessMunicipalityAccount: isMayor,
        cityPatrimonyShare,
        canRun,
        hasApplied,
        canVote,
        hasVoted,
        candidates: candidateRows.map((candidate) => ({
          id: candidate.id,
          name: namesByUserId.get(candidate.candidate_user_id) ?? 'Jogador',
          votes: cycle.phase === 'voting' ? candidate.votes : null,
          registeredAt: candidate.registered_at,
        })),
        taxHistory: taxRows.map((tax) => ({
          year: tax.tax_year,
          total: Number(tax.total_tax),
          taxpayers: tax.taxpayer_count,
        })),
        lawProposal,
      });
    })().catch((error: unknown) => {
      console.error('Não foi possível consultar a governança municipal:', error);
      response.status(503).json({ error: 'municipal_governance_unavailable' });
    });
  });
  app.post('/api/cities/:id/candidates', requireAuth, (request, response) => {
    const actorId = authenticatedActorIds.get(request);
    if (!actorId || !residenceIdPattern.test(request.params.id)) {
      response.status(actorId ? 400 : 401).json({ error: actorId ? 'invalid_city' : 'unauthorized' });
      return;
    }

    void (async () => {
      const isMaster = await isMasterUser(actorId);
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
        const { rows: worldRows } = await client.query<{ current_year: number }>(
          `SELECT EXTRACT(YEAR FROM world_time AT TIME ZONE 'UTC')::int AS current_year
           FROM world_state
           WHERE id = 1
           FOR UPDATE`,
        );
        const currentYear = worldRows[0]?.current_year;
        if (currentYear === undefined) throw new Error('O relógio global não está inicializado.');
        const cycle = getMunicipalElectionCycle(currentYear);
        if (cycle.phase !== 'candidacy') {
          await client.query('ROLLBACK');
          response.status(409).json({ error: 'candidacy_closed' });
          return;
        }
        const { rows: cityRows } = await client.query<{ id: string }>(
          'SELECT id FROM city_assemblies WHERE id = $1',
          [request.params.id],
        );
        if (!cityRows[0]) {
          await client.query('ROLLBACK');
          response.status(404).json({ error: 'city_not_found' });
          return;
        }
        const property = await getPlayerPropertySnapshot(client, actorId);
        const cityPatrimony = property.cities.find(
          (city) => city.cityId === request.params.id,
        )?.patrimony ?? 0;
        if (!canRunForMayor(cityPatrimony, property.totalPatrimony, isMaster)) {
          await client.query('ROLLBACK');
          response.status(403).json({ error: 'candidate_patrimony_required' });
          return;
        }
        const { rows } = await client.query<{ id: string }>(
          `INSERT INTO municipal_candidates
             (id, city_id, mandate_start_year, candidate_user_id)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (city_id, mandate_start_year, candidate_user_id) DO NOTHING
           RETURNING id`,
          [randomUUID(), request.params.id, cycle.mandateStartYear, actorId],
        );
        if (!rows[0]) {
          await client.query('ROLLBACK');
          response.status(409).json({ error: 'already_a_candidate' });
          return;
        }
        await client.query('COMMIT');
        response.status(201).json({ id: rows[0].id });
      } catch (error) {
        await client.query('ROLLBACK').catch((rollbackError: unknown) => {
          console.error('Não foi possível reverter a candidatura municipal:', rollbackError);
        });
        throw error;
      } finally {
        client.release();
      }
    })().catch((error: unknown) => {
      console.error('Não foi possível registrar a candidatura municipal:', error);
      response.status(503).json({ error: 'municipal_candidacy_unavailable' });
    });
  });
  app.post('/api/cities/:id/law-vote', requireAuth, (request, response) => {
    const actorId = authenticatedActorIds.get(request);
    const position = request.body?.position;
    if (
      !actorId ||
      !residenceIdPattern.test(request.params.id) ||
      (position !== 'favor' && position !== 'oppose')
    ) {
      response.status(!actorId ? 401 : 400).json({
        error: !actorId ? 'unauthorized' : 'invalid_law_vote',
      });
      return;
    }
    void (async () => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
        const { rows: proposalRows } = await client.query<{
          id: string;
          end_year: number;
        }>(
          `SELECT id, end_year
           FROM municipal_law_proposals
           WHERE city_id = $1 AND status = 'voting'
           LIMIT 1`,
          [request.params.id],
        );
        if (!proposalRows[0]) {
          await client.query('ROLLBACK');
          response.status(409).json({ error: 'law_vote_unavailable' });
          return;
        }
        const { rows: worldRows } = await client.query<{ current_year: number }>(
          `SELECT EXTRACT(YEAR FROM world_time AT TIME ZONE 'UTC')::int AS current_year
           FROM world_state WHERE id = 1`,
        );
        if (
          worldRows[0]?.current_year !== undefined &&
          worldRows[0].current_year >= proposalRows[0].end_year
        ) {
          await client.query('ROLLBACK');
          response.status(409).json({ error: 'law_voting_closed' });
          return;
        }
        if (!await canPlayerVoteForMunicipalLaw(client, actorId, request.params.id)) {
          await client.query('ROLLBACK');
          response.status(403).json({ error: 'voter_patrimony_required' });
          return;
        }
        const { rows: accountRows } = await client.query<{ mayor_user_id: string }>(
          'SELECT mayor_user_id FROM municipality_accounts WHERE city_id = $1',
          [request.params.id],
        );
        const voteWeight = accountRows[0]?.mayor_user_id === actorId ? 2 : 1;
        await client.query(
          `INSERT INTO municipal_law_votes
             (proposal_id, voter_user_id, position, vote_weight)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (proposal_id, voter_user_id) DO UPDATE
           SET position = EXCLUDED.position,
               vote_weight = EXCLUDED.vote_weight,
               voted_at = clock_timestamp()`,
          [proposalRows[0].id, actorId, position, voteWeight],
        );
        await client.query('COMMIT');
        response.status(201).json({ voted: true, position, weight: voteWeight });
      } catch (error) {
        await client.query('ROLLBACK').catch((rollbackError: unknown) => {
          console.error('Não foi possível reverter o voto municipal em lei:', rollbackError);
        });
        throw error;
      } finally {
        client.release();
      }
    })().catch((error: unknown) => {
      console.error('Não foi possível registrar o voto municipal em lei:', error);
      response.status(503).json({ error: 'municipal_law_vote_unavailable' });
    });
  });
  app.post('/api/cities/:id/votes', requireAuth, (request, response) => {
    const actorId = authenticatedActorIds.get(request);
    const candidateId = request.body?.candidateId;
    if (
      !actorId ||
      !residenceIdPattern.test(request.params.id) ||
      typeof candidateId !== 'string' ||
      !residenceIdPattern.test(candidateId)
    ) {
      response.status(!actorId ? 401 : 400).json({
        error: !actorId ? 'unauthorized' : 'invalid_vote',
      });
      return;
    }

    void (async () => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
        const { rows: worldRows } = await client.query<{ current_year: number }>(
          `SELECT EXTRACT(YEAR FROM world_time AT TIME ZONE 'UTC')::int AS current_year
           FROM world_state
           WHERE id = 1
           FOR UPDATE`,
        );
        const currentYear = worldRows[0]?.current_year;
        if (currentYear === undefined) throw new Error('O relógio global não está inicializado.');
        const cycle = getMunicipalElectionCycle(currentYear);
        if (cycle.phase !== 'voting') {
          await client.query('ROLLBACK');
          response.status(409).json({ error: 'voting_closed' });
          return;
        }
        const property = await getPlayerPropertySnapshot(client, actorId);
        const cityPatrimony = property.cities.find(
          (city) => city.cityId === request.params.id,
        )?.patrimony ?? 0;
        if (!canVoteForMayor(cityPatrimony, property.totalPatrimony)) {
          await client.query('ROLLBACK');
          response.status(403).json({ error: 'voter_patrimony_required' });
          return;
        }
        const { rows: votes } = await client.query<{ voter_user_id: string }>(
          `INSERT INTO municipal_votes
             (city_id, mandate_start_year, voter_user_id, candidate_id)
           SELECT candidate.city_id, candidate.mandate_start_year, $4, candidate.id
           FROM municipal_candidates candidate
           WHERE candidate.city_id = $1
             AND candidate.mandate_start_year = $2
             AND candidate.id = $3
           ON CONFLICT (city_id, mandate_start_year, voter_user_id) DO NOTHING
           RETURNING voter_user_id`,
          [request.params.id, cycle.mandateStartYear, candidateId, actorId],
        );
        if (!votes[0]) {
          await client.query('ROLLBACK');
          const { rows: candidateRows } = await client.query(
            `SELECT id FROM municipal_candidates
             WHERE id = $1 AND city_id = $2 AND mandate_start_year = $3`,
            [candidateId, request.params.id, cycle.mandateStartYear],
          );
          response.status(candidateRows[0] ? 409 : 404).json({
            error: candidateRows[0] ? 'already_voted' : 'candidate_not_found',
          });
          return;
        }
        await client.query('COMMIT');
        response.status(201).json({ voted: true });
      } catch (error) {
        await client.query('ROLLBACK').catch((rollbackError: unknown) => {
          console.error('Não foi possível reverter o voto municipal:', rollbackError);
        });
        throw error;
      } finally {
        client.release();
      }
    })().catch((error: unknown) => {
      console.error('Não foi possível registrar o voto municipal:', error);
      response.status(503).json({ error: 'municipal_voting_unavailable' });
    });
  });
  app.get('/api/cities/:id/consumption', requireAuth, (request, response) => {
    if (!residenceIdPattern.test(request.params.id)) {
      response.status(400).json({ error: 'invalid_city' });
      return;
    }

    void (async () => {
      const { rows: cityRows } = await pool.query<{ id: string }>(
        'SELECT id FROM city_assemblies WHERE id = $1',
        [request.params.id],
      );
      if (!cityRows[0]) {
        response.status(404).json({ error: 'city_not_found' });
        return;
      }

      const { rows } = await pool.query<{
        product_id: string;
        last_quantity: number;
        last_consumer_quantity: number;
        last_desired_quantity: number;
        last_desired_consumers: number;
        last_desired_records: number;
        last_spent: number;
        last_consumers: number;
        month_quantity: number;
        month_consumer_quantity: number;
        month_desired_quantity: number;
        month_desired_consumers: number;
        month_desired_records: number;
        month_spent: number;
        month_consumers: number;
      }>(
        `WITH today AS (
           SELECT (world_time AT TIME ZONE 'UTC')::date AS day
           FROM world_state WHERE id = 1
         )
         SELECT consumption.product_id,
                COALESCE(SUM(consumption.quantity)
                  FILTER (WHERE consumption.day = (SELECT day FROM today)), 0)::float8 AS last_quantity,
                COALESCE(SUM(consumption.quantity)
                  FILTER (WHERE consumption.day = (SELECT day FROM today)
                    AND consumption.consumers IS NOT NULL), 0)::float8 AS last_consumer_quantity,
                COALESCE(SUM(consumption.desired_quantity)
                  FILTER (WHERE consumption.day = (SELECT day FROM today)), 0)::float8 AS last_desired_quantity,
                COALESCE(SUM(consumption.consumers)
                  FILTER (WHERE consumption.day = (SELECT day FROM today)
                    AND consumption.desired_quantity IS NOT NULL), 0)::float8 AS last_desired_consumers,
                COUNT(consumption.desired_quantity)
                  FILTER (WHERE consumption.day = (SELECT day FROM today))::int AS last_desired_records,
                COALESCE(SUM(consumption.spent)
                  FILTER (WHERE consumption.day = (SELECT day FROM today)), 0)::float8 AS last_spent,
                COALESCE(SUM(consumption.consumers)
                  FILTER (WHERE consumption.day = (SELECT day FROM today)), 0)::float8 AS last_consumers,
                COALESCE(SUM(consumption.quantity), 0)::float8 AS month_quantity,
                COALESCE(SUM(consumption.quantity)
                  FILTER (WHERE consumption.consumers IS NOT NULL), 0)::float8 AS month_consumer_quantity,
                COALESCE(SUM(consumption.desired_quantity), 0)::float8 AS month_desired_quantity,
                COALESCE(SUM(consumption.consumers)
                  FILTER (WHERE consumption.desired_quantity IS NOT NULL), 0)::float8 AS month_desired_consumers,
                COUNT(consumption.desired_quantity)::int AS month_desired_records,
                COALESCE(SUM(consumption.spent), 0)::float8 AS month_spent,
                COALESCE(SUM(consumption.consumers), 0)::float8 AS month_consumers
         FROM residence_consumption consumption
         JOIN all_buildings building ON building.id = consumption.building_id
         WHERE building.city_id = $1
           AND consumption.day > (SELECT day FROM today) - 30
         GROUP BY consumption.product_id`,
        [request.params.id],
      );
      response.json({
        baseConsumptionByProduct: Object.fromEntries(demandBasicByProduct),
        products: rows.map((row) => ({
          productId: row.product_id,
          lastDayPerPerson: row.last_consumers > 0
            ? row.last_consumer_quantity / row.last_consumers
            : 0,
          lastDayDesiredPerPerson: row.last_desired_records > 0
            ? row.last_desired_consumers > 0
              ? row.last_desired_quantity / row.last_desired_consumers
              : 0
            : null,
          monthPerPerson: row.month_consumers > 0
            ? row.month_consumer_quantity / row.month_consumers
            : 0,
          monthDesiredPerPerson: row.month_desired_records > 0
            ? row.month_desired_consumers > 0
              ? row.month_desired_quantity / row.month_desired_consumers
              : 0
            : null,
          lastDayAveragePrice: row.last_quantity > 0 ? row.last_spent / row.last_quantity : null,
          monthAveragePrice: row.month_quantity > 0 ? row.month_spent / row.month_quantity : null,
        })),
      });
    })().catch((error: unknown) => {
      console.error('Não foi possível consultar o consumo da cidade:', error);
      response.status(503).json({ error: 'city_unavailable' });
    });
  });
  app.get('/api/residential-buildings/:id/residence-benefit', requireAuth, (request, response) => {
    if (!residenceIdPattern.test(request.params.id)) {
      response.status(400).json({ error: 'invalid_residence' });
      return;
    }
    const rentQuery = request.query.rent;
    const isRentSimulation = rentQuery !== undefined;
    const simulatedRent = isRentSimulation && typeof rentQuery === 'string'
      ? parseRent({ rent: Number(rentQuery) }, null)
      : null;
    if (isRentSimulation && simulatedRent === null) {
      response.status(400).json({ error: 'invalid_rent' });
      return;
    }
    void (async () => {
      const { rows } = await pool.query<{
        created_by: string;
        city_id: string;
        building_type: ResidenceType;
        tile_x: number;
        tile_y: number;
        rent: number;
        occupants: number;
        daily_income: number;
        monthly_products_cost: number;
        product_contributions: { productId: string; contribution: number }[];
      }>(
        `WITH selected AS (
           SELECT building.id, building.created_by, building.city_id, building.tile_x, building.tile_y,
                  building.building_type, building.rent, building.occupants,
                  CASE WHEN building.building_type = ANY(${FIXED_PRODUCTION_RESIDENCE_TYPES_SQL})
                       THEN building.residence_production_daily_income
                       ELSE COALESCE(SUM(assignments.count * workplace.wage), 0)::float8
                         / GREATEST(building.occupants, 1)
                  END AS daily_income,
                  COALESCE(product_totals.monthly_products_cost, 0)::float8 AS monthly_products_cost,
                  COALESCE(product_totals.product_contributions, '[]'::jsonb) AS product_contributions
           FROM all_buildings building
           LEFT JOIN job_assignments assignments ON assignments.residence_id = building.id
           LEFT JOIN all_buildings workplace ON workplace.id = assignments.workplace_id
           LEFT JOIN LATERAL (
             WITH product_costs AS (
               SELECT product_id,
                      (SUM(quantity) FILTER (WHERE consumers IS NOT NULL)
                        / NULLIF(SUM(consumers), 0))
                        * (SUM(spent) FILTER (WHERE consumers IS NOT NULL)
                          / NULLIF(SUM(quantity) FILTER (WHERE consumers IS NOT NULL), 0))
                        AS contribution
               FROM residence_consumption
               WHERE building_id = building.id
                 AND day >= (SELECT world_time::date FROM world_state WHERE id = 1) - 30
                 AND day < (SELECT world_time::date FROM world_state WHERE id = 1)
               GROUP BY product_id
             )
             SELECT SUM(contribution)::float8 AS monthly_products_cost,
                    jsonb_agg(jsonb_build_object(
                      'productId', product_id,
                      'contribution', contribution
                    ) ORDER BY product_id) AS product_contributions
             FROM product_costs
           ) product_totals ON TRUE
           WHERE building.id = $1
           GROUP BY building.id, product_totals.monthly_products_cost, product_totals.product_contributions
         )
         SELECT selected.created_by, selected.city_id, selected.building_type,
                selected.tile_x, selected.tile_y,
                selected.rent, selected.occupants,
                selected.daily_income, selected.monthly_products_cost,
                selected.product_contributions
         FROM selected`,
        [request.params.id],
      );
      const row = rows[0];
      if (!row || getResidenceDefinition(row.building_type)?.kind !== 'residence') {
        response.status(row ? 400 : 404).json({ error: row ? 'not_a_residence' : 'residence_not_found' });
        return;
      }
      if (isRentSimulation && RESIDENCES[row.building_type].chargesRent === false) {
        response.status(400).json({ error: 'rent_not_supported' });
        return;
      }
      if (isRentSimulation && row.created_by !== authenticatedUserIds.get(request)) {
        response.status(403).json({ error: 'residence_not_owned' });
        return;
      }
      if (isRentSimulation && simulatedRent !== null) {
        let cityPopulation: number | null = null;
        if (row.city_id) {
          const { rows: cityPopulationRows } = await pool.query<{ population: number }>(
            `SELECT COALESCE(SUM(occupants), 0)::int AS population
             FROM all_buildings WHERE city_id = $1`,
            [row.city_id],
          );
          cityPopulation = cityPopulationRows[0]?.population ?? 0;
        }
        const maximumRent = getMaxRentForCityPopulation(cityPopulation);
        if (simulatedRent > maximumRent) {
          response.status(400).json({ error: 'rent_exceeds_city_limit', maximumRent });
          return;
        }
      }
      const residenceTypes = Object.values(RESIDENCES)
        .filter((definition) => definition.kind === 'residence')
        .map((definition) => definition.type);
      const { rows: cityResidences } = await pool.query<{
        id: string;
        created_by: string;
        building_type: ResidenceType;
        tile_x: number;
        tile_y: number;
        occupants: number;
        residence_production_daily_income: number;
        employed: number;
        payroll: number;
      }>(
        `SELECT home.id, home.created_by, home.building_type, home.tile_x, home.tile_y, home.occupants,
                home.residence_production_daily_income,
                COALESCE(SUM(assignments.count), 0)::int AS employed,
                COALESCE(SUM(assignments.count * workplace.wage), 0)::float8 AS payroll
         FROM all_buildings home
         LEFT JOIN job_assignments assignments ON assignments.residence_id = home.id
         LEFT JOIN all_buildings workplace ON workplace.id = assignments.workplace_id
         WHERE home.city_id = $1
           AND home.status = 'completed'
           AND home.building_type = ANY($2::text[])
         GROUP BY home.id`,
        [row.city_id, residenceTypes],
      );
      const patrimonyClient = await pool.connect();
      let ownerPatrimonies: Map<string, number>;
      try {
        ownerPatrimonies = await getPlayerTotalPatrimonies(
          patrimonyClient,
          cityResidences.map((home) => home.created_by),
        );
      } finally {
        patrimonyClient.release();
      }
      const cityEmployees = cityResidences.reduce((total, home) => total + home.employed, 0);
      const cityAverageSalary = cityEmployees > 0
        ? cityResidences.reduce(
            (total, home) =>
              total +
              (isFixedProductionResidence(home.building_type)
                ? home.residence_production_daily_income * home.employed
                : home.payroll),
            0,
          ) / cityEmployees
        : 0;
      const { rows: workplaceRows } = await pool.query<{
        building_type: ResidenceType;
        tile_x: number;
        tile_y: number;
        wage: number;
        desired_workers: number;
        status: ResidentialBuilding['status'];
        employed: number;
      }>(
        `SELECT workplace.building_type, workplace.tile_x, workplace.tile_y,
                workplace.wage, workplace.desired_workers, workplace.status,
                COALESCE(SUM(assignment.count), 0)::int AS employed
         FROM all_buildings workplace
         LEFT JOIN job_assignments assignment ON assignment.workplace_id = workplace.id
         WHERE workplace.city_id = $1
           AND (
             workplace.building_type <> ALL($2::text[])
             OR workplace.status = 'under_construction'
           )
         GROUP BY workplace.id`,
        [row.city_id, residenceTypes],
      );
      const employmentOffers: ResidenceEmploymentOffer[] = workplaceRows.flatMap((workplace) => {
        const desiredWorkers = Math.min(
          workplace.desired_workers,
          getMaxDesiredWorkers(workplace.building_type, workplace.status),
        );
        const vacancies = Math.max(0, desiredWorkers - workplace.employed);
        return vacancies > 0
          ? [{
              cityId: row.city_id,
              type: workplace.building_type,
              x: workplace.tile_x,
              y: workplace.tile_y,
              wage: workplace.wage,
              vacancies,
            }]
          : [];
      });
      const appealValues = calculateResidenceAppeals(
        cityResidences.map((home) => ({
          id: home.id,
          cityId: row.city_id,
          type: home.building_type,
          x: home.tile_x + RESIDENCES[home.building_type].width / 2,
          y: home.tile_y + RESIDENCES[home.building_type].height / 2,
          occupants: home.occupants,
          employed: home.employed,
          capacity: RESIDENCES[home.building_type].capacity,
          salaryAverage: isFixedProductionResidence(home.building_type)
            ? home.residence_production_daily_income
            : home.employed > 0 ? home.payroll / home.employed : 0,
          cityAverageSalary,
          ownerPatrimony: getPlayerTotalPatrimony(ownerPatrimonies, home.created_by),
          constructionAppeal: RESIDENCES[home.building_type].localAppeal,
        })),
        employmentOffers,
      ).get(request.params.id);
      if (!appealValues) {
        throw new Error(`Não foi possível calcular os apreços da residência ${request.params.id}.`);
      }
      const calculation = calculateResidenceBenefit({
        rent: simulatedRent ?? row.rent,
        monthlyCost: (simulatedRent ?? row.rent) + row.monthly_products_cost,
        dailyIncome: getResidenceBenefitIncome(
          row.occupants,
          row.daily_income,
          cityAverageSalary,
        ),
        ...appealValues,
      });
      response.json({ ...calculation, productContributions: row.product_contributions });
    })().catch((error: unknown) => {
      console.error('Não foi possível calcular o benefício da residência:', error);
      response.status(503).json({ error: 'residence_benefit_unavailable' });
    });
  });
  app.patch('/api/residential-buildings/:id/position', requireAuth, (request, response) => {
    const userId = authenticatedUserIds.get(request);
    const { x, y } = request.body ?? {};
    if (
      !residenceIdPattern.test(request.params.id) ||
      typeof x !== 'number' ||
      !Number.isInteger(x) ||
      typeof y !== 'number' ||
      !Number.isInteger(y)
    ) {
      response.status(400).json({ error: 'invalid_residence' });
      return;
    }
    if (!userId) {
      response.status(401).json({ error: 'unauthorized' });
      return;
    }

    void (async () => {
      if (!(await isMasterUser(userId))) {
        response.status(403).json({ error: 'master_required' });
        return;
      }
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
        const { rows: selectedRows } = await client.query<{
          id: string;
          building_type: ResidenceType;
          city_id: string;
          created_by: string;
        }>(
          `SELECT id, building_type, city_id, created_by
           FROM all_buildings
           WHERE id = $1
           FOR UPDATE`,
          [request.params.id],
        );
        const selected = selectedRows[0];
        if (!selected) {
          await client.query('ROLLBACK');
          response.status(404).json({ error: 'residence_not_found' });
          return;
        }
        if (selected.building_type === 'export_import_center') {
          const { rows: offerRows } = await client.query<{ has_open_offers: boolean }>(
            `SELECT EXISTS (
               SELECT 1 FROM export_import_offers
               WHERE seller_center_id = $1 AND status = 'open' AND remaining_quantity > 0
             ) AS has_open_offers`,
            [selected.id],
          );
          if (offerRows[0]?.has_open_offers) {
            await client.query('ROLLBACK');
            response.status(409).json({ error: 'export_import_center_has_open_offers' });
            return;
          }
        } else {
          const { rows: reservationRows } = await client.query<{ has_reservations: boolean }>(
            `SELECT EXISTS (
               SELECT 1
               FROM export_import_offer_reservations reservation
               JOIN export_import_offers offer
                 ON offer.id = reservation.offer_id
               WHERE reservation.source_building_id = $1
                 AND offer.status = 'open' AND offer.remaining_quantity > 0
             ) AS has_reservations`,
            [selected.id],
          );
          if (reservationRows[0]?.has_reservations) {
            await client.query('ROLLBACK');
            response.status(409).json({ error: 'export_import_stock_reserved' });
            return;
          }
        }

        const { rows: cityRows } = await client.query<{
          id: string;
          name: string;
          center_x: number;
          center_y: number;
          minimum_wage: number;
          population: number;
          economy: number;
          zones: CityZone[];
        }>(
          `SELECT city.id, city.name, city.center_x, city.center_y, city.minimum_wage,
                  city.population, city.economy,
                  COALESCE(
                    json_agg(json_build_object(
                      'id', zone.id, 'cityId', zone.city_id, 'type', zone.zone_type,
                      'minX', zone.min_x, 'minY', zone.min_y, 'maxX', zone.max_x, 'maxY', zone.max_y
                    ) ORDER BY zone.min_y, zone.min_x) FILTER (WHERE zone.id IS NOT NULL),
                    '[]'::json
                  ) AS zones
           FROM city_assemblies city
           LEFT JOIN city_zones zone ON zone.city_id = city.id
           GROUP BY city.id`,
        );
        const { rows: buildingRows } = await client.query<ResidentialBuildingRow>(
          `SELECT ${ALL_BUILDING_COLUMNS} FROM all_buildings`,
        );
        const buildings = buildingRows.map(mapResidentialBuilding);
        const wellbeingByCity = getCityWellbeingById(buildingRows);
        const cities: CityAssembly[] = cityRows.map((city) => ({
          id: city.id,
          name: city.name,
          centerX: city.center_x,
          centerY: city.center_y,
          minimumWage: city.minimum_wage,
          population: city.population,
          wellbeing: wellbeingByCity.get(city.id) ?? 0,
          economy: city.economy,
          zones: city.zones,
        }));
        const movingBuilding = buildings.find((building) => building.id === selected.id);
        if (!movingBuilding) throw new Error(`A construção ${selected.id} não pôde ser carregada.`);
        const definition = RESIDENCES[selected.building_type];
        const position = { x, y };
        const { rows: roadRows } = await client.query<{ tile_x: number; tile_y: number }>(
          'SELECT tile_x, tile_y FROM road_tiles',
        );
        const roads = roadRows.map((road) => ({ x: road.tile_x, y: road.tile_y }));
        const placementError = getResidencePlacementError(
          selected.building_type,
          position,
          cities,
          buildings.filter((building) => building.id !== selected.id),
          roads,
          (tileX, tileY) => landTileIds.has(mapGenerator.getTileAt(tileX, tileY).tileId),
          WORLD_CONFIG,
        );
        if (placementError) {
          await client.query('ROLLBACK');
          response.status(400).json({ error: placementError });
          return;
        }

        const destinationCity = cities.find(
          (city) =>
            x >= city.centerX - MUNICIPAL_AREA_RADIUS &&
            y >= city.centerY - MUNICIPAL_AREA_RADIUS &&
            x + definition.width - 1 <= city.centerX + MUNICIPAL_AREA_RADIUS &&
            y + definition.height - 1 <= city.centerY + MUNICIPAL_AREA_RADIUS,
        );
        if (!destinationCity) {
          await client.query('ROLLBACK');
          response.status(400).json({ error: 'outside_municipality' });
          return;
        }
        if (selected.building_type === 'export_import_center') {
          const { rows: centerRows } = await client.query<{ exists: boolean }>(
            `SELECT EXISTS (
               SELECT 1 FROM all_buildings
               WHERE created_by = $1 AND city_id = $2
                 AND building_type = 'export_import_center' AND id <> $3
             ) AS exists`,
            [selected.created_by, destinationCity.id, selected.id],
          );
          if (centerRows[0]?.exists) {
            await client.query('ROLLBACK');
            response.status(409).json({ error: 'export_import_center_limit' });
            return;
          }
        }
        if (destinationCity.id !== selected.city_id) {
          const tileUsage = await getPlayerOwnedTileUsage(client, selected.created_by);
          const buildingTiles = definition.width * definition.height;
          const tileLimitError = exceedsOwnedTileLimits({
            cityTiles: tileUsage.byCity.get(destinationCity.id) ?? 0,
            playerTiles: Math.max(0, tileUsage.total - buildingTiles),
            additionalTiles: buildingTiles,
          });
          if (tileLimitError) {
            await client.query('ROLLBACK');
            response.status(409).json({ error: tileLimitError });
            return;
          }
        }
        const { rows: links } = await client.query<{
          building_type: ResidenceType;
          tile_x: number;
          tile_y: number;
        }>(
          `SELECT other.building_type, other.tile_x, other.tile_y
           FROM building_warehouse_links link
           JOIN all_buildings other
             ON other.id = CASE WHEN link.building_id = $1 THEN link.warehouse_id ELSE link.building_id END
           WHERE link.building_id = $1 OR link.warehouse_id = $1`,
          [selected.id],
        );
        if (links.some((linked) =>
          !isWithinLinkRadius(
            { type: selected.building_type, ...position },
            { type: linked.building_type, x: linked.tile_x, y: linked.tile_y },
          ),
        )) {
          await client.query('ROLLBACK');
          response.status(400).json({ error: 'warehouse_out_of_range' });
          return;
        }

        const { rows: updatedRows } = await client.query<ResidentialBuildingRow>(
          `UPDATE all_buildings
           SET tile_x = $2, tile_y = $3, city_id = $4
           WHERE id = $1
           RETURNING ${ALL_BUILDING_COLUMNS}`,
          [selected.id, x, y, destinationCity.id],
        );
        await removeCrossCityJobAssignments(client, selected.id);
        await client.query('COMMIT');
        response.json(mapResidentialBuilding(updatedRows[0]));
        void publishCities().catch((error: unknown) => {
          console.error('A construção foi movida, mas a atualização do mundo falhou:', error);
        });
      } catch (error: unknown) {
        await client.query('ROLLBACK').catch((rollbackError: unknown) => {
          console.error('Não foi possível reverter a movimentação da construção:', rollbackError);
        });
        console.error('Não foi possível movimentar a construção:', error);
        response.status(503).json({ error: 'residence_move_unavailable' });
      } finally {
        client.release();
      }
    })().catch((error: unknown) => {
      console.error('Não foi possível autorizar a movimentação da construção:', error);
      response.status(503).json({ error: 'residence_move_unavailable' });
    });
  });
  app.post('/api/residential-buildings', requireAuth, (request, response) => {
    const userId = authenticatedUserIds.get(request);
    if (!userId) {
      response.status(401).json({ error: 'unauthorized' });
      return;
    }

    const type = request.body?.type;
    const x = request.body?.x;
    const y = request.body?.y;
    const desiredWorkers = request.body?.desiredWorkers;
    if (
      !isPlayerBuildableConstructionType(type) ||
      typeof x !== 'number' ||
      !Number.isInteger(x) ||
      typeof y !== 'number' ||
      !Number.isInteger(y) ||
      (desiredWorkers !== undefined &&
        (type === 'warehouse' ||
          typeof desiredWorkers !== 'number' ||
          !Number.isSafeInteger(desiredWorkers) ||
          desiredWorkers < 0 ||
          desiredWorkers > getMaxDesiredWorkers(type, 'under_construction')))
    ) {
      response.status(400).json({ error: 'invalid_residence' });
      return;
    }

    const definition = RESIDENCES[type];
    void isMasterUser(userId)
      .then((isMaster) => {
        void createResidentialBuilding(
          definition.type,
          { x, y },
          userId,
          isMaster,
          authenticatedMunicipalityCityIds.get(request),
          desiredWorkers,
        )
          .then(({ building, error }) => {
            if (!building) {
              response.status(error === 'wrong_municipality' ? 403 : 409).json({ error });
              return;
            }
            response.status(201).json(building);
            void publishCities().catch((publishError: unknown) => {
              console.error('A residência foi iniciada, mas a atualização do mundo falhou:', publishError);
            });
          })
          .catch((error: unknown) => {
            console.error('Não foi possível iniciar a construção residencial:', error);
            response.status(503).json({ error: 'residence_creation_unavailable' });
          });
      })
      .catch((error: unknown) => {
        console.error('Não foi possível verificar as permissões do jogador:', error);
        response.status(503).json({ error: 'authorization_unavailable' });
      });
  });
  app.post(
    '/api/residential-buildings/:id/complete',
    requireAuth,
    requireMasterAuth,
    (request, response) => {
      if (
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
          request.params.id,
        )
      ) {
        response.status(400).json({ error: 'invalid_residence' });
        return;
      }

      void completeResidentialBuilding(request.params.id)
        .then(({ building, error }) => {
          if (!building) {
            response.status(error === 'building_not_found' ? 404 : 409).json({ error });
            return;
          }
          response.json(building);
          void publishCities().catch((publishError: unknown) => {
            console.error('A residência foi concluída, mas a atualização do mundo falhou:', publishError);
          });
        })
        .catch((error: unknown) => {
          console.error('Não foi possível concluir a residência:', error);
          response.status(503).json({ error: 'residence_completion_unavailable' });
        });
    },
  );
  const residenceIdPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  app.get('/api/residential-buildings/:id/ownership', requireAuth, (request, response) => {
    const userId = authenticatedUserIds.get(request);
    if (!residenceIdPattern.test(request.params.id)) {
      response.status(400).json({ error: 'invalid_residence' });
      return;
    }
    if (!userId) {
      response.status(401).json({ error: 'unauthorized' });
      return;
    }

    void pool
      .query<{ created_by: string }>(
        'SELECT created_by FROM all_buildings WHERE id = $1',
        [request.params.id],
      )
      .then(({ rows }) => {
        if (!rows[0]) {
          response.status(404).json({ error: 'residence_not_found' });
          return;
        }
        response.json({ isOwner: rows[0].created_by === userId });
      })
      .catch((error: unknown) => {
        console.error('Não foi possível consultar o dono da construção:', error);
        response.status(503).json({ error: 'residence_unavailable' });
      });
  });
  app.get('/api/residential-buildings/:id/residents', requireAuth, (request, response) => {
    if (!residenceIdPattern.test(request.params.id)) {
      response.status(400).json({ error: 'invalid_residence' });
      return;
    }

    void (async () => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
        const { rows: buildingRows } = await client.query<{
          building_type: ResidenceType;
        }>(
          'SELECT building_type FROM all_buildings WHERE id = $1',
          [request.params.id],
        );
        const building = buildingRows[0];
        if (!building) {
          await client.query('ROLLBACK');
          response.status(404).json({ error: 'residence_not_found' });
          return;
        }
        if (RESIDENCES[building.building_type]?.kind !== 'residence') {
          await client.query('ROLLBACK');
          response.status(400).json({ error: 'not_a_residence' });
          return;
        }
        const { rows: groupRows } = await client.query<{
          status: ResidentStatus;
          education_level: number;
          people: number;
          average_qualification: number;
        }>(
          `SELECT status, education_level, people,
                  average_qualification::float8 AS average_qualification
           FROM resident_population_groups
           WHERE residence_id = $1`,
          [request.params.id],
        );
        const groups: ResidentGroup[] = [];
        for (const status of ['active', 'dependent'] as const) {
          for (let educationLevel = 4; educationLevel >= 0; educationLevel -= 1) {
            const group = groupRows.find(
              (row) =>
                row.status === status &&
                row.education_level === educationLevel,
            );
            groups.push({
              status,
              educationLevel: educationLevel as EducationLevel,
              people: group?.people ?? 0,
              averageQualification: group?.average_qualification ?? 0,
            });
          }
        }
        const { rows: extraordinaryRows } = await client.query<{
          id: string;
          name: string;
          age: number;
          status: ResidentStatus;
          education_level: number;
          qualification: number;
          workplace_type: ResidenceType | null;
          workplace_number: number | null;
        }>(
          `SELECT person.id, person.name, person.age, person.status,
                  person.education_level, person.qualification::float8 AS qualification,
                  workplace.building_type AS workplace_type,
                  workplace.building_number AS workplace_number
           FROM extraordinary_residents AS person
           LEFT JOIN all_buildings AS workplace ON workplace.id = person.workplace_id
           WHERE person.residence_id = $1
           ORDER BY person.qualification DESC, person.name, person.id`,
          [request.params.id],
        );
        const details: ResidenceResidentDetails = {
          groups,
          extraordinaryResidents: extraordinaryRows.map((person) => ({
            id: person.id,
            name: person.name,
            age: person.age,
            status: person.status,
            educationLevel: person.education_level as EducationLevel,
            qualification: person.qualification,
            workplace: person.workplace_type && person.workplace_number !== null
              ? getResidentialBuildingName(
                  person.workplace_type,
                  person.workplace_number,
                )
              : null,
          })),
        };
        await client.query('COMMIT');
        response.json(details);
      } finally {
        client.release();
      }
    })().catch((error: unknown) => {
      console.error('Não foi possível consultar os moradores da residência:', error);
      if (!response.headersSent) {
        response.status(503).json({ error: 'residents_unavailable' });
      }
    });
  });
  app.get('/api/residential-buildings/:id/warehouse-log', requireAuth, (request, response) => {
    if (!residenceIdPattern.test(request.params.id)) {
      response.status(400).json({ error: 'invalid_residence' });
      return;
    }
    const userId = authenticatedUserIds.get(request);
    if (!userId) {
      response.status(401).json({ error: 'unauthorized' });
      return;
    }
    void (async () => {
      const { rows: owners } = await pool.query<{ created_by: string }>(
        'SELECT created_by FROM all_buildings WHERE id = $1 AND building_type = $2',
        [request.params.id, 'warehouse'],
      );
      if (!owners[0]) {
        response.status(404).json({ error: 'warehouse_not_found' });
        return;
      }
      if (owners[0].created_by !== userId) {
        response.status(403).json({ error: 'forbidden' });
        return;
      }
      const { rows: events } = await pool.query<{
        day: string;
        linked_id: string;
        linked_type: string;
        product_id: string;
        direction: string;
        wanted: number;
        moved: number;
        work_points: number | null;
        phase: string | null;
        source_id: string | null;
        source_type: string | null;
        destination_id: string | null;
        destination_type: string | null;
        source_stock_before: number | null;
        source_stock_after: number | null;
        destination_stock_before: number | null;
        destination_stock_after: number | null;
        reason: string | null;
        error_detail: string | null;
      }>(
        `SELECT to_char(day, 'YYYY-MM-DD') AS day, linked_id, linked_type, product_id, direction,
                wanted, moved, work_points, phase, source_id, source_type,
                destination_id, destination_type, source_stock_before, source_stock_after,
                destination_stock_before, destination_stock_after, reason, error_detail
         FROM warehouse_transport_log
         WHERE warehouse_id = $1
         ORDER BY day DESC, id ASC
         LIMIT 300`,
        [request.params.id],
      );
      const { rows: days } = await pool.query<{ day: string; work_points: number }>(
        `SELECT to_char(day, 'YYYY-MM-DD') AS day, work_points
         FROM production_history WHERE building_id = $1 ORDER BY day DESC LIMIT 30`,
        [request.params.id],
      );
      response.json({
        days: days.map((row) => ({ day: row.day, workPoints: row.work_points })),
        events: events.map((row) => {
          const workPoints =
            row.work_points ??
            (row.moved > 0 ? getTransportDemand(row.product_id, row.moved) : 0);
          if (!Number.isFinite(workPoints)) {
            throw new Error(
              `Não foi possível calcular Work Points para o produto ${row.product_id} no histórico do armazém.`,
            );
          }
          return {
            day: row.day,
            linkedId: row.linked_id,
            buildingType: row.linked_type,
            productId: row.product_id,
            direction: row.direction,
            wanted: row.wanted,
            moved: row.moved,
            workPoints,
            phase: row.phase,
            sourceId: row.source_id,
            sourceType: row.source_type,
            destinationId: row.destination_id,
            destinationType: row.destination_type,
            sourceStockBefore: row.source_stock_before,
            sourceStockAfter: row.source_stock_after,
            destinationStockBefore: row.destination_stock_before,
            destinationStockAfter: row.destination_stock_after,
            reason: row.reason,
            errorDetail: row.error_detail,
          };
        }),
      });
    })().catch((error: unknown) => {
      console.error('Não foi possível consultar o histórico do armazém:', error);
      response.status(503).json({ error: 'residence_unavailable' });
    });
  });
  app.get('/api/residential-buildings/:id/production-history', requireAuth, (request, response) => {
    if (!residenceIdPattern.test(request.params.id)) {
      response.status(400).json({ error: 'invalid_residence' });
      return;
    }
    void pool
      .query<{
        day: string;
        work_points: number;
        produced: number;
        transported: number;
        efficiency: number;
      }>(
        `SELECT to_char(day, 'YYYY-MM-DD') AS day, work_points, produced, transported, efficiency
         FROM production_history
         WHERE building_id = $1
         ORDER BY day DESC
         LIMIT 30`,
        [request.params.id],
      )
      .then(({ rows }) => {
        response.json({
          days: rows.map((row) => ({
            day: row.day,
            workPoints: row.work_points,
            produced: row.produced,
            transported: row.transported,
            efficiency: row.efficiency,
          })),
        });
      })
      .catch((error: unknown) => {
        console.error('Não foi possível consultar o histórico de produção:', error);
        response.status(503).json({ error: 'residence_unavailable' });
      });
  });
  app.get('/api/residential-buildings/:id/commerce-history', requireAuth, (request, response) => {
    if (!residenceIdPattern.test(request.params.id)) {
      response.status(400).json({ error: 'invalid_residence' });
      return;
    }
    const userId = authenticatedUserIds.get(request);
    if (!userId) {
      response.status(401).json({ error: 'unauthorized' });
      return;
    }
    void (async () => {
      const { rows: owners } = await pool.query<{ created_by: string }>(
        `SELECT created_by FROM all_buildings
         WHERE id = $1 AND building_type = ANY($2::text[])`,
        [request.params.id, SHOP_TYPES],
      );
      if (!owners[0]) {
        response.status(404).json({ error: 'shop_not_found' });
        return;
      }
      if (owners[0].created_by !== userId) {
        response.status(403).json({ error: 'forbidden' });
        return;
      }
      const { rows } = await pool.query<{
        day: string;
        employee_expense: number;
        product_expense: number;
        units_sold: number;
        units_lost: number;
        sale_price: number;
      }>(
        `SELECT to_char(day, 'YYYY-MM-DD') AS day,
                employee_expense, product_expense, units_sold, units_lost, sale_price
         FROM commerce_history
         WHERE building_id = $1
         ORDER BY day DESC
         LIMIT 30`,
        [request.params.id],
      );
      response.json({
        days: rows.map((row) => {
          const { revenue, profitLoss } = getShopProfitLoss(
            row.units_sold,
            row.sale_price,
            row.employee_expense,
            row.product_expense,
          );
          return {
            day: row.day,
            employeeExpense: row.employee_expense,
            productExpense: row.product_expense,
            unitsSold: row.units_sold,
            unitsLost: row.units_lost,
            salePrice: row.sale_price,
            revenue,
            profitLoss,
          };
        }),
      });
    })().catch((error: unknown) => {
      console.error('Não foi possível consultar o histórico do comércio:', error);
      response.status(503).json({ error: 'residence_unavailable' });
    });
  });
  app.post('/api/residential-buildings/:id/simulate-sales', requireAuth, (request, response) => {
    if (!residenceIdPattern.test(request.params.id)) {
      response.status(400).json({ error: 'invalid_residence' });
      return;
    }
    const userId = authenticatedUserIds.get(request);
    if (!userId) {
      response.status(401).json({ error: 'unauthorized' });
      return;
    }
    const price = parsePrice(request.body);
    const workSettings =
      typeof request.body === 'object' && request.body !== null
        ? parseWorkSettings({ ...request.body, desiredWorkers: 0 })
        : null;
    if (price === null || workSettings === null) {
      response.status(400).json({ error: 'invalid_sale_simulation_settings' });
      return;
    }

    void (async () => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
        const { rows: targetRows } = await client.query<{
          id: string;
          created_by: string;
          city_id: string | null;
          building_type: ResidenceType;
          status: string;
          city_minimum_wage: number;
        }>(
          `SELECT building.id, building.created_by, building.city_id,
                  building.building_type, building.status, city.minimum_wage AS city_minimum_wage
           FROM all_buildings building
           JOIN city_assemblies city ON city.id = building.city_id
           WHERE building.id = $1`,
          [request.params.id],
        );
        const target = targetRows[0];
        if (!target) {
          await client.query('ROLLBACK');
          response.status(404).json({ error: 'shop_not_found' });
          return;
        }
        if (target.created_by !== userId) {
          await client.query('ROLLBACK');
          response.status(403).json({ error: 'shop_not_owned' });
          return;
        }
        const targetDefinition = getResidenceDefinition(target.building_type);
        if (
          target.status !== 'completed' ||
          targetDefinition?.kind !== 'shop' ||
          !targetDefinition.stockProductId ||
          !target.city_id
        ) {
          await client.query('ROLLBACK');
          response.status(400).json({ error: 'not_a_completed_shop' });
          return;
        }
        const cityId = target.city_id;

        const { rows: buildingRows } = await client.query<{
          id: string;
          created_by: string;
          city_id: string;
          building_type: ResidenceType;
          tile_x: number;
          tile_y: number;
          status: string;
          price: number;
          stock: number;
          wage: number;
          work_hours_per_day: number;
          occupants: number;
          wellbeing: number;
        }>(
          `SELECT id, created_by, city_id, building_type, tile_x, tile_y, status,
                  price::float8 AS price, stock, wage::float8 AS wage,
                  work_hours_per_day, occupants, wellbeing::float8 AS wellbeing
           FROM all_buildings
           WHERE city_id = $1`,
          [cityId],
        );
        const { rows: assignmentRows } = await client.query<{
          workplace_id: string;
          residence_id: string | null;
          temporary_city_id: string | null;
          count: number;
          residence_wellbeing: number | null;
          temporary_worker_technique: number | null;
        }>(
          `SELECT assignments.workplace_id, assignments.residence_id,
                  assignments.temporary_city_id, assignments.count,
                  residence.wellbeing::float8 AS residence_wellbeing,
                  assignments.temporary_worker_technique::float8
                    AS temporary_worker_technique
           FROM job_assignments assignments
           JOIN all_buildings workplace ON workplace.id = assignments.workplace_id
           LEFT JOIN all_buildings residence ON residence.id = assignments.residence_id
           WHERE workplace.city_id = $1
             AND (residence.city_id = $1 OR assignments.temporary_city_id = $1)`,
          [cityId],
        );
        const assignmentsForIncome = assignmentRows.flatMap((assignment) =>
          assignment.residence_id === null ? [] : [{
          workplaceId: assignment.workplace_id,
          residenceId: assignment.residence_id,
          count: assignment.count,
          }]);
        const averageTechniques = mapAverageWorkerTechniques(assignmentRows);
        const residentialRows = buildingRows.filter((building) => {
          return (
            building.status === 'completed' &&
            getResidenceDefinition(building.building_type)?.kind === 'residence'
          );
        });
        const targetTechnique = averageTechniques.get(target.id) ??
          getWorkerTechnique(getAverageWellbeing(residentialRows));
        const targetWage = workSettings.wageByTechnique
          ? getTechniqueAdjustedWage(
              workSettings.wagePerTechniqueRate,
              targetTechnique,
              target.city_minimum_wage,
            )
          : workSettings.wage;
        if (!workSettings.wageByTechnique && targetWage < target.city_minimum_wage) {
          await client.query('ROLLBACK');
          response.status(400).json({ error: 'invalid_sale_simulation_settings' });
          return;
        }
        const wages = new Map(
          buildingRows.map((building) => [
            building.id,
            building.id === target.id ? targetWage : building.wage,
          ]),
        );
        const averageIncomes = getAverageIncomes(
          residentialRows.map((residence) => ({ id: residence.id })),
          wages,
          assignmentsForIncome,
        );
        const workersByWorkplace = new Map<string, number>();
        const consumersByResidence = new Map<string, number>();
        for (const assignment of assignmentRows) {
          workersByWorkplace.set(
            assignment.workplace_id,
            (workersByWorkplace.get(assignment.workplace_id) ?? 0) + assignment.count,
          );
          if (assignment.residence_id === null) continue;
          consumersByResidence.set(
            assignment.residence_id,
            (consumersByResidence.get(assignment.residence_id) ?? 0) + assignment.count,
          );
        }
        const shopRows = buildingRows.filter((building) => {
          const definition = getResidenceDefinition(building.building_type);
          return (
            building.status === 'completed' &&
            definition?.kind === 'shop' &&
            Boolean(definition.stockProductId)
          );
        });
        const shops: SalesShop[] = shopRows.map((building) => {
          const definition = getResidenceDefinition(building.building_type);
          if (!definition?.stockProductId) {
            throw new Error(`O comércio ${building.id} não tem produto de venda configurado.`);
          }
          const workers = workersByWorkplace.get(building.id) ?? 0;
          const workHours =
            building.id === target.id ? workSettings.workHoursPerDay : building.work_hours_per_day;
          return {
            id: building.id,
            ownerId: building.created_by,
            cityId: building.city_id,
            productId: definition.stockProductId,
            type: building.building_type,
            x: building.tile_x,
            y: building.tile_y,
            price: building.id === target.id ? price : building.price,
            stock: building.stock,
            capacity: getShopSalesCapacity(
              building.building_type,
              workers *
                getDailyWorkPoints(
                  workHours,
                  RESIDENCE_STATS.health,
                  averageTechniques.get(building.id) ?? 10,
                ),
              workers,
            ),
          };
        });
        const residences: SalesResidence[] = residentialRows.map((building) => ({
          id: building.id,
          ownerId: building.created_by,
          cityId: building.city_id,
          type: building.building_type,
          x: building.tile_x,
          y: building.tile_y,
          consumers: consumersByResidence.get(building.id) ?? 0,
          averageIncome: averageIncomes.get(building.id) ?? 0,
          wellbeing: building.wellbeing,
        }));
        const { rows: worldRows } = await client.query<{ day: string }>(
          `SELECT to_char(world_time AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day
           FROM world_state WHERE id = 1`,
        );
        const world = worldRows[0];
        if (!world) throw new Error('O relógio do mundo não está disponível para a simulação.');
        const shopTypes = [...new Set(shopRows.map((shop) => shop.building_type))];
        const { rows: monthlySalesRows } = await client.query<{
          building_type: ResidenceType;
          units_sold: number;
          sale_price: number;
        }>(
          `SELECT shop.building_type, history.units_sold, history.sale_price
           FROM commerce_history history
           JOIN all_buildings shop ON shop.id = history.building_id
           WHERE shop.city_id = $1
             AND history.day >= $2::date - $4::integer
             AND history.day < $2::date
             AND shop.status = 'completed'
             AND shop.building_type = ANY($3::text[])`,
          [cityId, world.day, shopTypes, GAME_RULES.consumption.averagePriceWindowDays],
        );
        const monthlySales: CityProductSale[] = monthlySalesRows.flatMap((sale) => {
          const productId = getResidenceDefinition(sale.building_type)?.stockProductId;
          return productId
            ? [{
                cityId,
                productId,
                unitsSold: sale.units_sold,
                price: sale.sale_price,
              }]
            : [];
        });
        const averagePrices = getCityProductAveragePrices(shops, monthlySales);
        const targetShop = shops.find((shop) => shop.id === target.id);
        if (!targetShop) throw new Error(`Não foi possível carregar a loja ${target.id}.`);
        const simulation: ShopSalesSimulation = simulateShopSales(
          target.id,
          residences,
          shops,
          demandBasicByProduct,
          averagePrices,
          {
            price,
            dailyCapacity: targetShop.capacity,
            wage: targetWage,
            workers: workersByWorkplace.get(target.id) ?? 0,
          },
          Math.random,
          monthlySales,
        );
        await client.query('COMMIT');
        response.json(simulation);
      } catch (error) {
        await client.query('ROLLBACK').catch((rollbackError: unknown) => {
          console.error('Não foi possível reverter a simulação de vendas:', rollbackError);
        });
        throw error;
      } finally {
        client.release();
      }
    })().catch((error: unknown) => {
      console.error('Não foi possível simular as vendas com os dados atuais:', error);
      response.status(503).json({ error: 'sale_simulation_unavailable' });
    });
  });
  app.get('/api/residential-buildings/:id/consumption', requireAuth, (request, response) => {
    if (!residenceIdPattern.test(request.params.id)) {
      response.status(400).json({ error: 'invalid_residence' });
      return;
    }
    void pool
      .query<{
        product_id: string;
        last_quantity: number;
        last_spent: number;
        last_consumer_quantity: number;
        last_consumers: number;
        last_desired_quantity: number;
        last_desired_consumers: number;
        last_desired_records: number;
        month_quantity: number;
        month_consumer_quantity: number;
        month_spent: number;
        month_consumers: number;
        month_desired_quantity: number;
        month_desired_consumers: number;
        month_desired_records: number;
      }>(
        `WITH today AS (SELECT (world_time AT TIME ZONE 'UTC')::date AS day FROM world_state WHERE id = 1)
         SELECT product_id,
                COALESCE(SUM(quantity) FILTER (WHERE day = (SELECT day FROM today)), 0) AS last_quantity,
                COALESCE(SUM(spent) FILTER (WHERE day = (SELECT day FROM today)), 0) AS last_spent,
                COALESCE(SUM(quantity) FILTER (
                  WHERE day = (SELECT day FROM today) AND consumers IS NOT NULL
                ), 0) AS last_consumer_quantity,
                COALESCE(SUM(consumers) FILTER (WHERE day = (SELECT day FROM today)), 0)::float8 AS last_consumers,
                COALESCE(SUM(desired_quantity)
                  FILTER (WHERE day = (SELECT day FROM today)), 0)::float8 AS last_desired_quantity,
                COALESCE(SUM(consumers)
                  FILTER (WHERE day = (SELECT day FROM today)
                    AND desired_quantity IS NOT NULL), 0)::float8 AS last_desired_consumers,
                COUNT(desired_quantity)
                  FILTER (WHERE day = (SELECT day FROM today))::int AS last_desired_records,
                COALESCE(SUM(quantity), 0) AS month_quantity,
                COALESCE(SUM(quantity) FILTER (WHERE consumers IS NOT NULL), 0) AS month_consumer_quantity,
                COALESCE(SUM(spent), 0) AS month_spent,
                COALESCE(SUM(consumers), 0)::float8 AS month_consumers,
                COALESCE(SUM(desired_quantity), 0)::float8 AS month_desired_quantity,
                COALESCE(SUM(consumers)
                  FILTER (WHERE desired_quantity IS NOT NULL), 0)::float8 AS month_desired_consumers,
                COUNT(desired_quantity)::int AS month_desired_records
         FROM residence_consumption
         WHERE building_id = $1 AND day > (SELECT day FROM today) - 30
         GROUP BY product_id`,
        [request.params.id],
      )
      .then(async ({ rows }) => {
        const { rows: buildingRows } = await pool.query<{
          city_id: string | null;
          wellbeing_breakdown: unknown;
        }>(
          'SELECT city_id, wellbeing_breakdown FROM all_buildings WHERE id = $1',
          [request.params.id],
        );
        const rawWellbeingBreakdown = buildingRows[0]?.wellbeing_breakdown;
        const wellbeingBreakdown = rawWellbeingBreakdown == null
          ? null
          : parseResidenceWellbeingBreakdown(rawWellbeingBreakdown);
        if (rawWellbeingBreakdown != null && !wellbeingBreakdown) {
          throw new Error(`A composição de bem-estar da residência ${request.params.id} é inválida.`);
        }
        let commerceBasketCosts: Record<BasketType, number> | null = null;
        const cityId = buildingRows[0]?.city_id;
        if (cityId) {
          const [{ rows: shopRows }, { rows: saleRows }] = await Promise.all([
            pool.query<{ building_type: string; price: number }>(
              `SELECT building_type, price
               FROM all_buildings
               WHERE city_id = $1
                 AND status = 'completed'
                 AND building_type = ANY($2::text[])`,
              [cityId, SHOP_TYPES],
            ),
            pool.query<{
              building_type: string;
              units_sold: number;
              sale_price: number;
            }>(
              `WITH today AS (
                 SELECT (world_time AT TIME ZONE 'UTC')::date AS day
                 FROM world_state
                 WHERE id = 1
               )
               SELECT shop.building_type, history.units_sold, history.sale_price
               FROM commerce_history history
               JOIN all_buildings shop ON shop.id = history.building_id
               WHERE shop.city_id = $1
                 AND history.day >= (SELECT day FROM today) - $2::integer
                 AND history.day < (SELECT day FROM today)
                 AND shop.status = 'completed'
                 AND shop.building_type = ANY($3::text[])`,
              [cityId, GAME_RULES.consumption.averagePriceWindowDays, SHOP_TYPES],
            ),
          ]);
          const shops = shopRows.flatMap((shop) => {
            const productId = getResidenceDefinition(shop.building_type)?.stockProductId;
            return productId ? [{ cityId, productId, price: shop.price }] : [];
          });
          const history: CityProductSale[] = saleRows.flatMap((sale) => {
            const productId = getResidenceDefinition(sale.building_type)?.stockProductId;
            return productId
              ? [{
                  cityId,
                  productId,
                  unitsSold: sale.units_sold,
                  price: sale.sale_price,
                }]
              : [];
          });
          const averagePrices = getCityProductAveragePrices(shops, history);
          const basketBreakdown = getBasketBreakdown(
            cityId,
            demandBasicByProduct,
            averagePrices,
            shops,
            history,
          );
          commerceBasketCosts = {
            basic: getBasketCost(basketBreakdown, 'basic'),
            intermediate: getBasketCost(basketBreakdown, 'intermediate'),
            advanced: getBasketCost(basketBreakdown, 'advanced'),
            goods: getBasketCost(basketBreakdown, 'goods'),
            noble: getBasketCost(basketBreakdown, 'noble'),
            goodsIntermediate: getBasketCost(basketBreakdown, 'goodsIntermediate'),
            goodsAdvanced: getBasketCost(basketBreakdown, 'goodsAdvanced'),
            goodsNoble: getBasketCost(basketBreakdown, 'goodsNoble'),
          };
        }
        const consumptionByProduct = new Map(rows.map((row) => [row.product_id, row]));
        const wellbeingContributions = calculateResidenceProductWellbeingContributions(
          [...demandBasicByProduct.keys()].map((productId) => {
            const row = consumptionByProduct.get(productId);
            return {
              productId,
              quantity: Number(row?.month_consumer_quantity ?? 0),
              consumerDays: row?.month_consumers ?? 0,
            };
          }),
          demandBasicByProduct,
        );
        const wellbeingContributionByProduct = Object.fromEntries(
          [...wellbeingContributions].map(([productId, contribution]) => [
            productId,
            contribution.totalContribution,
          ]),
        );
        const wellbeingContributionDetailsByProduct = Object.fromEntries(
          [...wellbeingContributions].map(([productId, contribution]) => [
            productId,
            {
              ownContribution: contribution.ownContribution,
              substitutions: contribution.substitutions,
            },
          ]),
        );
        response.json({
          wellbeingContributionByProduct,
          wellbeingContributionDetailsByProduct,
          wellbeingBreakdown,
          commerceBasketCosts,
          products: rows.map((row) => ({
            productId: row.product_id,
            lastDayPerPerson: row.last_consumers > 0
              ? row.last_consumer_quantity / row.last_consumers
              : 0,
            lastDayDesiredPerPerson: row.last_desired_records > 0
              ? row.last_desired_consumers > 0
                ? row.last_desired_quantity / row.last_desired_consumers
                : 0
              : null,
            monthPerPerson: row.month_consumers > 0
              ? row.month_consumer_quantity / row.month_consumers
              : 0,
            monthDesiredPerPerson: row.month_desired_records > 0
              ? row.month_desired_consumers > 0
                ? row.month_desired_quantity / row.month_desired_consumers
                : 0
              : null,
            lastDayAveragePrice: row.last_quantity > 0 ? row.last_spent / row.last_quantity : null,
            monthAveragePrice: row.month_quantity > 0 ? row.month_spent / row.month_quantity : null,
          })),
        });
      })
      .catch((error: unknown) => {
        console.error('Não foi possível consultar o consumo da residência:', error);
        response.status(503).json({ error: 'residence_unavailable' });
      });
  });
  app.get('/api/residential-buildings/:id/local-demand', requireAuth, (request, response) => {
    if (!residenceIdPattern.test(request.params.id)) {
      response.status(400).json({ error: 'invalid_building' });
      return;
    }

    void pool.connect().then(async (client) => {
      try {
        await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
        const { rows: anchorRows } = await client.query<{
          city_id: string;
          building_type: ResidenceType;
          tile_x: number;
          tile_y: number;
          day: Date;
        }>(
          `SELECT building.city_id, building.building_type,
                  building.tile_x, building.tile_y,
                  (SELECT (world_time AT TIME ZONE 'UTC')::date
                   FROM world_state WHERE id = 1) AS day
           FROM all_buildings building
           WHERE building.id = $1`,
          [request.params.id],
        );
        const anchor = anchorRows[0];
        if (!anchor) {
          await client.query('COMMIT');
          response.status(404).json({ error: 'building_not_found' });
          return;
        }

        const maxFootprintDimension = Math.max(
          ...Object.values(RESIDENCES).map((definition) =>
            Math.max(definition.width, definition.height),
          ),
        );
        const searchPadding = WORKER_SEARCH_RADIUS * 3 + maxFootprintDimension;
        const populationPadding = WORKER_SEARCH_RADIUS + maxFootprintDimension;
        const residenceTypes = Object.entries(RESIDENCES).flatMap(([type, definition]) =>
          definition.kind === 'residence' ? [type] : [],
        );
        const { rows: buildingRows } = await client.query<{
          id: string;
          building_number: number;
          building_type: ResidenceType;
          tile_x: number;
          tile_y: number;
          status: ResidentialBuilding['status'];
          price: number;
          stock: number;
          wage: number;
          work_hours_per_day: number;
          occupants: number;
          active_residents: number;
          dependent_residents: number;
          desired_workers: number;
        }>(
          `SELECT building.id, building.building_number,
                  building.building_type, building.tile_x, building.tile_y,
                  building.status, building.occupants, building.desired_workers,
                  building.price::float8 AS price,
                  building.stock, building.wage::float8 AS wage,
                  building.work_hours_per_day,
                  COALESCE(resident_counts.active_residents, 0)::int AS active_residents,
                  COALESCE(resident_counts.dependent_residents, 0)::int AS dependent_residents
           FROM all_buildings building
           LEFT JOIN LATERAL (
             SELECT COALESCE(SUM(population.people)
                       FILTER (WHERE population.status = 'active'), 0)::int AS active_residents,
                    COALESCE(SUM(population.people)
                       FILTER (WHERE population.status = 'dependent'), 0)::int AS dependent_residents
             FROM (
               SELECT population.status, population.people
               FROM resident_population_groups population
               WHERE population.residence_id = building.id
               UNION ALL
               SELECT person.status, 1::int AS people
               FROM extraordinary_residents person
               WHERE person.residence_id = building.id
             ) population
             WHERE building.building_type = ANY($5::text[])
               AND building.tile_x BETWEEN $2::int - $6::int AND $2::int + $6::int
               AND building.tile_y BETWEEN $3::int - $6::int AND $3::int + $6::int
           ) resident_counts ON TRUE
           WHERE building.city_id = $1
             AND building.tile_x BETWEEN $2::int - $4::int AND $2::int + $4::int
             AND building.tile_y BETWEEN $3::int - $4::int AND $3::int + $4::int`,
          [
            anchor.city_id,
            anchor.tile_x,
            anchor.tile_y,
            searchPadding,
            residenceTypes,
            populationPadding,
          ],
        );
        const nearbyBuildings = buildingRows.filter((building) =>
          isWithinWorkerSearchRadius(
            { type: anchor.building_type, x: anchor.tile_x, y: anchor.tile_y },
            { type: building.building_type, x: building.tile_x, y: building.tile_y },
          ),
        );
        const completedResidences = buildingRows.filter(
          (building) =>
            building.status === 'completed' &&
            getResidenceDefinition(building.building_type)?.kind === 'residence',
        );
        const anchorPosition = {
          type: anchor.building_type,
          x: anchor.tile_x,
          y: anchor.tile_y,
        };
        const competitionResidences = completedResidences
          .filter(
            (building) =>
              getDistanceBetweenBuildings(anchorPosition, {
                type: building.building_type,
                x: building.tile_x,
                y: building.tile_y,
              }) <= WORKER_SEARCH_RADIUS * 2,
          );
        const candidateShopBuildings = buildingRows.filter(
          (building) =>
            building.status === 'completed' &&
            getResidenceDefinition(building.building_type)?.kind === 'shop' &&
            getDistanceBetweenBuildings(anchorPosition, {
              type: building.building_type,
              x: building.tile_x,
              y: building.tile_y,
            }) <= WORKER_SEARCH_RADIUS * 3,
        );
        const targetShopBuildings = nearbyBuildings.filter(
          (building) =>
            building.status === 'completed' &&
            getResidenceDefinition(building.building_type)?.kind === 'shop' &&
            demandBasicByProduct.has(
              getResidenceDefinition(building.building_type)?.stockProductId ?? '',
            ),
        );
        const assignmentWorkplaceIds = [...new Set([
          ...nearbyBuildings.map((building) => building.id),
          ...candidateShopBuildings.map((building) => building.id),
        ])];
        const assignmentResidenceIds = competitionResidences.map((building) => building.id);
        const { rows: assignmentRows } =
          assignmentWorkplaceIds.length > 0 || assignmentResidenceIds.length > 0
            ? await client.query<{
                workplace_id: string;
              residence_id: string | null;
              temporary_city_id: string | null;
                count: number;
              residence_wellbeing: number | null;
              temporary_worker_technique: number | null;
                workplace_wage: number;
              }>(
              `SELECT assignments.workplace_id, assignments.residence_id,
                      assignments.temporary_city_id, assignments.count,
                      residence.wellbeing::float8 AS residence_wellbeing,
                      assignments.temporary_worker_technique::float8
                        AS temporary_worker_technique,
                        workplace.wage::float8 AS workplace_wage
                 FROM job_assignments assignments
                 JOIN all_buildings workplace ON workplace.id = assignments.workplace_id
               LEFT JOIN all_buildings residence ON residence.id = assignments.residence_id
               WHERE workplace.city_id = $1
                 AND (residence.city_id = $1 OR assignments.temporary_city_id = $1)
                   AND (
                     assignments.workplace_id = ANY($2::uuid[])
                     OR assignments.residence_id = ANY($3::uuid[])
                   )`,
                [anchor.city_id, assignmentWorkplaceIds, assignmentResidenceIds],
              )
            : { rows: [] };
        const workersByWorkplace = new Map<string, number>();
        const employedByResidence = new Map<string, number>();
        const wageTotalByResidence = new Map<string, number>();
        for (const assignment of assignmentRows) {
          workersByWorkplace.set(
            assignment.workplace_id,
            (workersByWorkplace.get(assignment.workplace_id) ?? 0) + assignment.count,
          );
          if (assignment.residence_id !== null) {
            employedByResidence.set(
              assignment.residence_id,
              (employedByResidence.get(assignment.residence_id) ?? 0) +
                assignment.count,
            );
            wageTotalByResidence.set(
              assignment.residence_id,
              (wageTotalByResidence.get(assignment.residence_id) ?? 0) +
                assignment.count * assignment.workplace_wage,
            );
          }
        }
        const averageTechniques = mapAverageWorkerTechniques(assignmentRows);
        const localResidences = nearbyBuildings
          .filter(
            (building) =>
              building.status === 'completed' &&
              getResidenceDefinition(building.building_type)?.kind === 'residence',
          )
          .map((building) => ({
            id: building.id,
            occupants: building.occupants,
            activeResidents: building.active_residents,
            dependentResidents: building.dependent_residents,
            employed: employedByResidence.get(building.id) ?? 0,
            wageTotal: wageTotalByResidence.get(building.id) ?? 0,
          }));
        const localResidenceIds = localResidences.map((residence) => residence.id);
        const { rows: residenceConsumptionRows } = localResidenceIds.length > 0
          ? await client.query<{
              residence_id: string;
              product_id: string;
              month_consumer_quantity: number;
              month_consumers: number;
            }>(
              `SELECT building_id::text AS residence_id, product_id,
                      COALESCE(SUM(quantity)
                        FILTER (WHERE consumers IS NOT NULL), 0)::float8
                        AS month_consumer_quantity,
                      COALESCE(SUM(consumers), 0)::float8 AS month_consumers
               FROM residence_consumption
               WHERE building_id = ANY($1::uuid[])
                 AND day > $2::date - 30
               GROUP BY building_id, product_id`,
              [localResidenceIds, anchor.day],
            )
          : { rows: [] };
        const consumptionByResidence = new Map<string, ResidenceProductConsumption[]>();
        for (const row of residenceConsumptionRows) {
          const entries = consumptionByResidence.get(row.residence_id) ?? [];
          entries.push({
            productId: row.product_id,
            quantity: row.month_consumer_quantity,
            consumerDays: row.month_consumers,
          });
          consumptionByResidence.set(row.residence_id, entries);
        }
        const residences: LocalDemandResidence[] = localResidences.map((residence) => {
          const wellbeingContributions = calculateResidenceProductWellbeingContributions(
            consumptionByResidence.get(residence.id) ?? [],
            demandBasicByProduct,
          );
          return {
            ...residence,
            wellbeingContributionByProduct: new Map(
              [...wellbeingContributions].map(([productId, contribution]) => [
                productId,
                contribution.totalContribution,
              ]),
            ),
          };
        });
        const openJobOffers = nearbyBuildings.reduce((total, building) => {
          const definition = getResidenceDefinition(building.building_type);
          if (!definition || (definition.kind === 'residence' && building.status !== 'under_construction')) {
            return total;
          }
          const desiredWorkers = Math.min(
            building.desired_workers,
            getMaxDesiredWorkers(building.building_type, building.status),
          );
          return total + Math.max(
            0,
            desiredWorkers - (workersByWorkplace.get(building.id) ?? 0),
          );
        }, 0);

        const cityShopTypes = SHOP_TYPES;
        const { rows: shopPriceRows } = targetShopBuildings.length > 0
          ? await client.query<{
              building_type: ResidenceType;
              price: number;
            }>(
              `SELECT building_type, price::float8 AS price
               FROM all_buildings
               WHERE city_id = $1
                 AND status = 'completed'
                 AND building_type = ANY($2::text[])`,
              [anchor.city_id, cityShopTypes],
            )
          : { rows: [] };
        const priceShops: Pick<SalesShop, 'cityId' | 'productId' | 'price'>[] =
          shopPriceRows.flatMap((shop) => {
            const productId = getResidenceDefinition(shop.building_type)?.stockProductId;
            return productId
              ? [{ cityId: anchor.city_id, productId, price: shop.price }]
              : [];
          });
        const shopTypes = [...new Set(shopPriceRows.map((shop) => shop.building_type))];
        const { rows: monthlySalesRows } = shopTypes.length > 0
          ? await client.query<{
              building_type: ResidenceType;
              units_sold: number;
              sale_price: number;
            }>(
              `SELECT shop.building_type,
                      SUM(history.units_sold)::float8 AS units_sold,
                      history.sale_price::float8 AS sale_price
               FROM commerce_history history
               JOIN all_buildings shop ON shop.id = history.building_id
               WHERE shop.city_id = $1
                 AND history.day >= $2::date - $4::integer
                 AND history.day < $2::date
                 AND shop.status = 'completed'
                 AND shop.building_type = ANY($3::text[])
                 AND history.units_sold > 0
               GROUP BY shop.building_type, history.sale_price`,
              [
                anchor.city_id,
                anchor.day,
                shopTypes,
                GAME_RULES.consumption.averagePriceWindowDays,
              ],
            )
          : { rows: [] };
        const monthlySales: CityProductSale[] = monthlySalesRows.flatMap((sale) => {
          const productId = getResidenceDefinition(sale.building_type)?.stockProductId;
          return productId
            ? [{
                cityId: anchor.city_id,
                productId,
                unitsSold: sale.units_sold,
                price: sale.sale_price,
              }]
            : [];
        });
        const averagePrices = getCityProductAveragePrices(priceShops, monthlySales);
        const competitionShops: CompetitionShop[] = candidateShopBuildings.flatMap((building) => {
          const definition = getResidenceDefinition(building.building_type);
          if (!definition?.stockProductId) return [];
          const workers = workersByWorkplace.get(building.id) ?? 0;
          return [{
            id: building.id,
            cityId: anchor.city_id,
            productId: definition.stockProductId,
            type: building.building_type,
            buildingNumber: building.building_number,
            ownerName: 'Jogador',
            x: building.tile_x,
            y: building.tile_y,
            price: building.price,
            stock: building.stock,
            capacity: getShopSalesCapacity(
              building.building_type,
              workers *
                getDailyWorkPoints(
                  building.work_hours_per_day,
                  RESIDENCE_STATS.health,
                  averageTechniques.get(building.id) ?? 10,
                ),
              workers,
            ),
          }];
        });
        const competitionResidencesForLocalShops: CompetitionResidence[] =
          competitionResidences.map((building) => {
            const consumers = employedByResidence.get(building.id) ?? 0;
            return {
              id: building.id,
              cityId: anchor.city_id,
              type: building.building_type,
              x: building.tile_x,
              y: building.tile_y,
              consumers,
              averageIncome:
                consumers > 0
                  ? (wageTotalByResidence.get(building.id) ?? 0) / consumers
                  : 0,
            };
          });
        const targetShopIds = new Set(
          targetShopBuildings.map((building) => building.id),
        );
        const competitionRowsByShop = calculateShopCompetitionRows(
          targetShopIds,
          competitionShops,
          competitionResidencesForLocalShops,
          demandBasicByProduct,
          averagePrices,
          monthlySales,
          priceShops,
        );
        const localDemandShops: LocalDemandShop[] = targetShopBuildings.flatMap((building) => {
          const productId = getResidenceDefinition(building.building_type)?.stockProductId;
          const row = competitionRowsByShop.get(building.id);
          return productId && row
            ? [{
                productId,
                offer: row.offer,
                potentialDemand: row.potentialDemand,
                price: row.price,
              }]
            : [];
        });
        const summary = calculateLocalDemandSummary(
          residences,
          localDemandShops,
          openJobOffers,
          demandBasicByProduct,
        );
        await client.query('COMMIT');
        response.json(summary);
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    }).catch((error: unknown) => {
      console.error('Não foi possível consultar a demanda local:', error);
      response.status(503).json({ error: 'local_demand_unavailable' });
    });
  });
  app.get('/api/residential-buildings/:id/competition', requireAuth, (request, response) => {
    if (!residenceIdPattern.test(request.params.id)) {
      response.status(400).json({ error: 'invalid_building' });
      return;
    }

    void pool.connect().then(async (client) => {
      try {
        await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
        const { rows: anchorRows } = await client.query<{
          id: string;
          city_id: string;
          building_type: ResidenceType;
          status: ResidentialBuilding['status'];
          active: boolean;
        }>(
          `SELECT id, city_id, building_type, status
           FROM all_buildings WHERE id = $1`,
          [request.params.id],
        );
        const anchor = anchorRows[0];
        if (!anchor) {
          await client.query('COMMIT');
          response.status(404).json({ error: 'building_not_found' });
          return;
        }
        const anchorDefinition = getResidenceDefinition(anchor.building_type);
        if (
          anchor.status !== 'completed' ||
          anchorDefinition?.kind !== 'shop' ||
          !anchorDefinition.stockProductId
        ) {
          await client.query('COMMIT');
          response.status(400).json({ error: 'not_a_completed_shop' });
          return;
        }

        const { rows: buildingRows } = await client.query<{
          id: string;
          building_number: number;
          city_id: string;
          building_type: ResidenceType;
          tile_x: number;
          tile_y: number;
          status: ResidentialBuilding['status'];
          created_by: string;
          price: number;
          stock: number;
          wage: number;
          work_hours_per_day: number;
          occupants: number;
          wellbeing: number;
        }>(
          `SELECT id, building_number, city_id, building_type, tile_x, tile_y, status, created_by,
                  price::float8 AS price, stock, wage::float8 AS wage,
                  work_hours_per_day, occupants, wellbeing::float8 AS wellbeing
           FROM all_buildings WHERE city_id = $1`,
          [anchor.city_id],
        );
        const { rows: assignmentRows } = await client.query<{
          workplace_id: string;
          residence_id: string | null;
          temporary_city_id: string | null;
          count: number;
          residence_wellbeing: number | null;
          temporary_worker_technique: number | null;
        }>(
          `SELECT assignments.workplace_id, assignments.residence_id,
                  assignments.temporary_city_id, assignments.count,
                  residence.wellbeing::float8 AS residence_wellbeing,
                  assignments.temporary_worker_technique::float8
                    AS temporary_worker_technique
           FROM job_assignments assignments
           JOIN all_buildings workplace ON workplace.id = assignments.workplace_id
           LEFT JOIN all_buildings residence ON residence.id = assignments.residence_id
           WHERE workplace.city_id = $1
             AND (residence.city_id = $1 OR assignments.temporary_city_id = $1)`,
          [anchor.city_id],
        );
        const completedResidences = buildingRows.filter(
          (building) =>
            building.status === 'completed' &&
            getResidenceDefinition(building.building_type)?.kind === 'residence',
        );
        const incomeByResidence = getAverageIncomes(
          completedResidences.map((residence) => ({ id: residence.id })),
          new Map(buildingRows.map((building) => [building.id, building.wage])),
          assignmentRows.flatMap((assignment) => assignment.residence_id === null ? [] : [{
            workplaceId: assignment.workplace_id,
            residenceId: assignment.residence_id,
            count: assignment.count,
          }]),
        );
        const averageTechniques = mapAverageWorkerTechniques(assignmentRows);
        const workersByShop = new Map<string, number>();
        const consumersByResidence = new Map<string, number>();
        for (const assignment of assignmentRows) {
          workersByShop.set(
            assignment.workplace_id,
            (workersByShop.get(assignment.workplace_id) ?? 0) + assignment.count,
          );
          if (assignment.residence_id === null) continue;
          consumersByResidence.set(
            assignment.residence_id,
            (consumersByResidence.get(assignment.residence_id) ?? 0) + assignment.count,
          );
        }
        const shopRows = buildingRows.filter(
          (building) =>
            building.status === 'completed' &&
            getResidenceDefinition(building.building_type)?.kind === 'shop',
        );
        const ownerNames = await getAccountDisplayNames(shopRows.map((shop) => shop.created_by));
        const shops: CompetitionShop[] = shopRows.flatMap((building) => {
          const definition = getResidenceDefinition(building.building_type);
          if (!definition?.stockProductId) return [];
          const workers = workersByShop.get(building.id) ?? 0;
          return [{
            id: building.id,
            ownerId: building.created_by,
            cityId: building.city_id,
            productId: definition.stockProductId,
            type: building.building_type,
            buildingNumber: building.building_number,
            ownerName: ownerNames.get(building.created_by) ?? 'Jogador',
            x: building.tile_x,
            y: building.tile_y,
            price: building.price,
            stock: building.stock,
            capacity: getShopSalesCapacity(
              building.building_type,
              workers *
                getDailyWorkPoints(
                  building.work_hours_per_day,
                  RESIDENCE_STATS.health,
                  averageTechniques.get(building.id) ?? 10,
                ),
              workers,
            ),
          }];
        });
        const residences: CompetitionResidence[] = completedResidences.map((building) => ({
          id: building.id,
          ownerId: building.created_by,
          cityId: building.city_id,
          type: building.building_type,
          x: building.tile_x,
          y: building.tile_y,
          consumers: consumersByResidence.get(building.id) ?? 0,
          averageIncome: incomeByResidence.get(building.id) ?? 0,
        }));
        const { rows: worldRows } = await client.query<{ day: string }>(
          `SELECT to_char(world_time AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day
           FROM world_state WHERE id = 1`,
        );
        const world = worldRows[0];
        if (!world) throw new Error('O relógio do mundo não está disponível para a concorrência.');
        const shopTypes = [...new Set(shopRows.map((shop) => shop.building_type))];
        const { rows: monthlySalesRows } = shopTypes.length > 0
          ? await client.query<{
              building_type: ResidenceType;
              units_sold: number;
              sale_price: number;
            }>(
              `SELECT shop.building_type, history.units_sold, history.sale_price
               FROM commerce_history history
               JOIN all_buildings shop ON shop.id = history.building_id
               WHERE shop.city_id = $1
                 AND history.day >= $2::date - $4::integer
                 AND history.day < $2::date
                 AND shop.status = 'completed'
                 AND shop.building_type = ANY($3::text[])`,
              [
                anchor.city_id,
                world.day,
                shopTypes,
                GAME_RULES.consumption.averagePriceWindowDays,
              ],
            )
          : { rows: [] };
        const monthlySales: CityProductSale[] = monthlySalesRows.flatMap((sale) => {
          const productId = getResidenceDefinition(sale.building_type)?.stockProductId;
          return productId
            ? [{
                cityId: anchor.city_id,
                productId,
                unitsSold: sale.units_sold,
                price: sale.sale_price,
              }]
            : [];
        });
        const averagePrices = getCityProductAveragePrices(shops, monthlySales);
        const targetShop = shops.find((shop) => shop.id === anchor.id);
        if (!targetShop) {
          throw new Error(`Não foi possível carregar a loja ${anchor.id} para calcular a concorrência.`);
        }
        const wantsDynamicPricePreview = request.query.dynamicPricePreview === '1';
        const wantsAvailabilityPricePreview = request.query.availabilityPricePreview === '1';
        let dynamicPricePreview: DynamicPricePreview | undefined;
        let availabilityPricePreview: AvailabilityPricePreview | undefined;
        if (wantsDynamicPricePreview || wantsAvailabilityPricePreview) {
          if (authenticatedUserIds.get(request) !== targetShop.ownerId) {
            await client.query('ROLLBACK');
            response.status(403).json({ error: 'shop_not_owned' });
            return;
          }
          let unitCost: number | undefined;
          if (wantsDynamicPricePreview) {
            const { rows: costRows } = await client.query<{ unit_cost: number }>(
              `SELECT unit_cost::float8 AS unit_cost
               FROM player_product_costs
               WHERE user_id = $1 AND product_id = $2`,
              [targetShop.ownerId, targetShop.productId],
            );
            unitCost = costRows[0]?.unit_cost;
            if (unitCost === undefined) {
              dynamicPricePreview = { nextPrice: null, reason: 'unit_cost_unavailable' };
            }
          }
          if (wantsAvailabilityPricePreview || unitCost !== undefined) {
            const { rows: nextDaySalesRows } = shopTypes.length > 0
              ? await client.query<{
                  building_type: ResidenceType;
                  units_sold: number;
                  sale_price: number;
                }>(
                  `SELECT shop.building_type, history.units_sold,
                          history.sale_price::float8 AS sale_price
                   FROM commerce_history history
                   JOIN all_buildings shop ON shop.id = history.building_id
                   WHERE shop.city_id = $1
                     AND history.day >= ($2::date + 1 - $4::integer)
                     AND history.day < ($2::date + 1)
                     AND shop.status = 'completed'
                     AND shop.building_type = ANY($3::text[])`,
                  [
                    anchor.city_id,
                    world.day,
                    shopTypes,
                    GAME_RULES.consumption.averagePriceWindowDays,
                  ],
                )
              : { rows: [] };
            const nextDaySales: CityProductSale[] = nextDaySalesRows.flatMap((sale) => {
              const productId = getResidenceDefinition(sale.building_type)?.stockProductId;
              return productId
                ? [{
                    cityId: anchor.city_id,
                    productId,
                    unitsSold: sale.units_sold,
                    price: sale.sale_price,
                  }]
                : [];
            });
            const nextDayAveragePrices = getCityProductAveragePrices(shops, nextDaySales);
            if (wantsDynamicPricePreview && unitCost !== undefined) {
              dynamicPricePreview = {
                nextPrice: estimateShopDynamicPrice(
                  targetShop.id,
                  unitCost,
                  shops,
                  residences,
                  demandBasicByProduct,
                  nextDayAveragePrices,
                  nextDaySales,
                ),
                reason: null,
              };
            }
            if (wantsAvailabilityPricePreview) {
              availabilityPricePreview = {
                nextPrice: estimateShopAvailabilityPrice(
                  targetShop.id,
                  shops,
                  residences,
                  demandBasicByProduct,
                  nextDayAveragePrices,
                  nextDaySales,
                ),
              };
            }
          }
        }
        const summary = calculateShopCompetition(
          anchor.id,
          shops,
          residences,
          demandBasicByProduct,
          averagePrices,
          monthlySales,
        );
        await client.query('COMMIT');
        response.json({
          ...summary,
          ...(dynamicPricePreview ? { dynamicPricePreview } : {}),
          ...(availabilityPricePreview ? { availabilityPricePreview } : {}),
        });
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    }).catch((error: unknown) => {
      console.error('Não foi possível consultar a concorrência comercial:', error);
      response.status(503).json({ error: 'shop_competition_unavailable' });
    });
  });
  app.get('/api/residential-buildings/:id/warehouse-transfer-quote', requireAuth, (request, response) => {
    const userId = authenticatedUserIds.get(request);
    const destinationId = request.query.destinationId;
    const productId = request.query.productId;
    if (
      !userId ||
      !residenceIdPattern.test(request.params.id) ||
      typeof destinationId !== 'string' ||
      !residenceIdPattern.test(destinationId) ||
      typeof productId !== 'string'
    ) {
      response.status(400).json({ error: 'invalid_transfer_request' });
      return;
    }

    void pool.connect().then(async (client) => {
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
        const result = await getManualWarehouseTransferQuote(
          client,
          userId,
          request.params.id,
          destinationId,
          productId,
        );
        if ('error' in result) {
          await client.query('ROLLBACK');
          const status =
            result.error === 'transfer_building_not_owned'
              ? 403
              : result.error === 'transfer_building_not_found'
                ? 404
                : result.error === 'world_unavailable'
                  ? 503
                  : 409;
          response.status(status).json({ error: result.error });
          return;
        }
        await client.query('COMMIT');
        response.json({
          maxQuantity: result.quote.maxQuantity,
          workPoints: getTransportDemand(productId, result.quote.maxQuantity),
          destinationStock: result.quote.destinationStock,
          destinationCapacity: result.quote.destinationCapacity,
        });
      } catch (error: unknown) {
        await client.query('ROLLBACK').catch((rollbackError: unknown) => {
          console.error('Não foi possível reverter a consulta de transferência:', rollbackError);
        });
        console.error('Não foi possível calcular os limites da transferência:', error);
        response.status(503).json({ error: 'transfer_unavailable' });
      } finally {
        client.release();
      }
    }).catch((error: unknown) => {
      console.error('Não foi possível iniciar a consulta de transferência:', error);
      response.status(503).json({ error: 'transfer_unavailable' });
    });
  });
  app.post('/api/residential-buildings/:id/warehouse-transfer', requireAuth, (request, response) => {
    const userId = authenticatedUserIds.get(request);
    const body = request.body as Record<string, unknown> | null;
    const destinationId = body?.destinationId;
    const productId = body?.productId;
    const quantity = body?.quantity;
    if (
      !userId ||
      !residenceIdPattern.test(request.params.id) ||
      typeof destinationId !== 'string' ||
      !residenceIdPattern.test(destinationId) ||
      typeof productId !== 'string' ||
      !Number.isInteger(quantity) ||
      (quantity as number) <= 0
    ) {
      response.status(400).json({ error: 'invalid_transfer_request' });
      return;
    }

    const failureReference = randomUUID().slice(0, 8).toUpperCase();
    let failureStage = 'connecting_to_database';
    void pool.connect().then(async (client) => {
      try {
        failureStage = 'beginning_transaction';
        await client.query('BEGIN');
        failureStage = 'acquiring_world_lock';
        await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
        failureStage = 'rechecking_transfer_limits';
        const result = await getManualWarehouseTransferQuote(
          client,
          userId,
          request.params.id,
          destinationId,
          productId,
        );
        if ('error' in result) {
          await client.query('ROLLBACK');
          const status =
            result.error === 'transfer_building_not_owned'
              ? 403
              : result.error === 'transfer_building_not_found'
                ? 404
                : result.error === 'world_unavailable'
                  ? 503
                  : 409;
          response.status(status).json({ error: result.error });
          return;
        }
        if ((quantity as number) > result.quote.maxQuantity) {
          await client.query('ROLLBACK');
          response.status(409).json({
            error: 'transfer_limit_exceeded',
            maxQuantity: result.quote.maxQuantity,
          });
          return;
        }

        failureStage = 'removing_product_from_source';
        const withdrawal = planWarehouseStockWithdrawal(
          result.quote.sourceWarehouseStock,
          result.quote.sourceGalpaoStocks,
          quantity as number,
        );
        if (withdrawal.warehouseQuantity > 0) {
          const { rowCount: sourceUpdated } = await client.query(
            `UPDATE warehouse_stock
             SET quantity = quantity - $3
             WHERE building_id = $1 AND product_id = $2 AND quantity >= $3`,
            [request.params.id, productId, withdrawal.warehouseQuantity],
          );
          if (sourceUpdated !== 1) {
            await client.query('ROLLBACK');
            response.status(409).json({ error: 'transfer_stock_changed' });
            return;
          }
        }
        if (withdrawal.extensionWithdrawals.length > 0) {
          const { rowCount: galpaoUpdated } = await client.query(
            `UPDATE building_input_stock AS stock
             SET quantity = stock.quantity - withdrawals.quantity
             FROM UNNEST($1::uuid[], $2::integer[]) AS withdrawals(building_id, quantity)
             WHERE stock.building_id = withdrawals.building_id
               AND stock.product_id = $3
               AND stock.quantity >= withdrawals.quantity`,
            [
              withdrawal.extensionWithdrawals.map((item) => item.buildingId),
              withdrawal.extensionWithdrawals.map((item) => item.quantity),
              productId,
            ],
          );
          if (galpaoUpdated !== withdrawal.extensionWithdrawals.length) {
            await client.query('ROLLBACK');
            response.status(409).json({ error: 'transfer_stock_changed' });
            return;
          }
        }
        if (result.quote.destinationColumn === 'input_stock') {
          failureStage = 'adding_product_to_destination';
          const { rowCount: destinationUpdated } = await client.query(
            `INSERT INTO building_input_stock (building_id, product_id, quantity)
             VALUES ($1, $2, $3)
             ON CONFLICT (building_id, product_id) DO UPDATE
             SET quantity = building_input_stock.quantity + EXCLUDED.quantity
             WHERE building_input_stock.quantity + EXCLUDED.quantity <= $4`,
            [
              destinationId,
              productId,
              quantity,
              result.quote.destinationCapacity ?? 0,
            ],
          );
          if (destinationUpdated !== 1) {
            await client.query('ROLLBACK');
            response.status(409).json({ error: 'transfer_destination_full' });
            return;
          }
        } else if (result.quote.destinationColumn) {
          failureStage = 'adding_product_to_destination';
          const column = result.quote.destinationColumn;
          const { rowCount: destinationUpdated } = await client.query(
            `UPDATE all_buildings
             SET ${column} = ${column} + $2
             WHERE id = $1 AND ${column} + $2 <= $3`,
            [
              destinationId,
              quantity,
              (result.quote.destinationCapacity ?? 0),
            ],
          );
          if (destinationUpdated !== 1) {
            await client.query('ROLLBACK');
            response.status(409).json({ error: 'transfer_destination_full' });
            return;
          }
        } else {
          failureStage = 'adding_product_to_destination';
          await client.query(
            `INSERT INTO warehouse_stock (building_id, product_id, quantity)
             VALUES ($1, $2, $3)
             ON CONFLICT (building_id, product_id)
             DO UPDATE SET quantity = warehouse_stock.quantity + EXCLUDED.quantity`,
            [destinationId, productId, quantity],
          );
        }
        failureStage = 'recording_transfer_history';
        const workPoints = getTransportDemand(productId, quantity as number);
        const sourceStockBefore =
          result.quote.sourceWarehouseStock +
          result.quote.sourceGalpaoStocks.reduce((total, item) => total + item.quantity, 0);
        await client.query(
          `INSERT INTO warehouse_transport_log
             (warehouse_id, day, linked_id, linked_type, product_id, direction, wanted, moved,
              work_points, phase, source_type, destination_id, destination_type,
              source_stock_before, source_stock_after, destination_stock_before,
              destination_stock_after, reason)
           VALUES ($1, $2::date, $3, $4, $5, 'in', $6, $6, $7, 'manual_transfer',
                   'warehouse_and_galpaos', $3, $4, $8, $9, $10, $10::integer + $6::integer, NULL)`,
          [
            request.params.id,
            result.quote.day,
            destinationId,
            result.quote.destinationType,
            productId,
            quantity,
            workPoints,
            sourceStockBefore,
            sourceStockBefore - (quantity as number),
            result.quote.destinationStock,
          ],
        );
        failureStage = 'registering_transport_work_points';
        await logWarehouseDemand(client, request.params.id, result.quote.day, workPoints);
        failureStage = 'committing_transaction';
        await client.query('COMMIT');
        response.json({ quantity, workPoints });
        void publishCities().catch((error: unknown) => {
          console.error('A transferência foi concluída, mas a atualização do mundo falhou:', error);
        });
      } catch (error: unknown) {
        await client.query('ROLLBACK').catch((rollbackError: unknown) => {
          console.error(
            `Não foi possível reverter a transferência do armazém [${failureReference}]:`,
            rollbackError,
          );
        });
        const reason = getManualTransferFailureReason(error);
        console.error(
          `Falha na transferência [${failureReference}] durante ${failureStage} (${reason}):`,
          error,
        );
        response.status(503).json({
          error: 'transfer_unavailable',
          failureReference,
          failureStage,
          reason,
        });
      } finally {
        client.release();
      }
    }).catch((error: unknown) => {
      const reason = getManualTransferFailureReason(error);
      console.error(
        `Não foi possível iniciar a transferência [${failureReference}] durante ${failureStage} (${reason}):`,
        error,
      );
      response.status(503).json({
        error: 'transfer_unavailable',
        failureReference,
        failureStage,
        reason,
      });
    });
  });
  app.get('/api/residential-buildings/:id/export-import', requireAuth, (request, response) => {
    const centerId = request.params.id;
    const actorId = authenticatedUserIds.get(request);
    const productFilter = request.query.productId;
    if (
      !residenceIdPattern.test(centerId) ||
      !actorId ||
      (productFilter !== undefined &&
        (typeof productFilter !== 'string' ||
          !PRODUCTS.some((product) => product.id === productFilter)))
    ) {
      response.status(400).json({ error: 'invalid_export_import_request' });
      return;
    }

    void (async () => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
        const { rows: centerRows } = await client.query<{
          id: string;
          created_by: string;
          building_type: ResidenceType;
          building_number: number;
          status: string;
          active: boolean;
          city_id: string | null;
          tile_x: number;
          tile_y: number;
          work_hours_per_day: number;
          city_name: string | null;
          import_export_tariffs: unknown;
        }>(
          `SELECT center.id, center.created_by, center.building_type,
                  center.building_number, center.status, center.active,
                  center.city_id, center.tile_x, center.tile_y,
                  center.work_hours_per_day, city.name AS city_name,
                  city.import_export_tariffs
           FROM all_buildings center
           LEFT JOIN city_assemblies city ON city.id = center.city_id
           WHERE center.id = $1`,
          [centerId],
        );
        const center = centerRows[0];
        if (
          !center ||
          center.building_type !== 'export_import_center' ||
          !center.city_id ||
          !center.city_name
        ) {
          await client.query('ROLLBACK');
          response.status(404).json({ error: 'export_import_center_not_found' });
          return;
        }
        const isOwner = center.created_by === actorId;
        const tariffs = parseImportExportTariffs(center.import_export_tariffs);
        if (!tariffs) throw new Error(`As tarifas municipais de ${center.city_id} são inválidas.`);

        const offerParams: unknown[] = [actorId];
        let productClause = '';
        if (typeof productFilter === 'string' && productFilter.length > 0) {
          offerParams.push(productFilter);
          productClause = 'AND offer.product_id = $2';
        }
        const { rows: offerRows } = await client.query<{
          id: string;
          seller_center_id: string;
          seller_city_id: string;
          seller_city_name: string;
          created_by: string;
          product_id: string;
          unit_price: string;
          remaining_quantity: number;
        }>(
          `SELECT offer.id, offer.seller_center_id, seller.city_id AS seller_city_id,
                  seller_city.name AS seller_city_name, seller.created_by,
                  offer.product_id, offer.unit_price::text, offer.remaining_quantity
           FROM export_import_offers offer
           JOIN all_buildings seller ON seller.id = offer.seller_center_id
           JOIN city_assemblies seller_city ON seller_city.id = seller.city_id
           WHERE offer.status = 'open' AND offer.remaining_quantity > 0
             AND (seller.created_by = $1 OR
                  (seller.status = 'completed' AND seller.active = TRUE))
             ${productClause}
           ORDER BY offer.created_at DESC, offer.id`,
          offerParams,
        );
        let availableStock: { productId: string; quantity: number }[] = [];
        let workPoints = { available: 0, generated: 0, spent: 0 };
        if (isOwner) {
          const { rows: warehouseStocks } = await client.query<{
            building_id: string;
            building_type: ResidenceType;
            tile_x: number;
            tile_y: number;
            product_id: string;
            quantity: number;
          }>(
            `SELECT building.id AS building_id, building.building_type,
                    building.tile_x, building.tile_y, stock.product_id,
                    GREATEST(stock.quantity - COALESCE(reserved.quantity, 0)
                      - COALESCE(setting.minimum_stock, 0), 0)::int AS quantity
             FROM all_buildings building
             JOIN warehouse_stock stock ON stock.building_id = building.id
             LEFT JOIN warehouse_product_settings setting
               ON setting.building_id = building.id AND setting.product_id = stock.product_id
             LEFT JOIN LATERAL (
               SELECT COALESCE(SUM(reservation.quantity), 0)::int AS quantity
               FROM export_import_offer_reservations reservation
               JOIN export_import_offers offer
                 ON offer.id = reservation.offer_id
                AND offer.status = 'open' AND offer.remaining_quantity > 0
               WHERE reservation.source_building_id = building.id
                 AND offer.product_id = stock.product_id
             ) reserved ON TRUE
             WHERE building.created_by = $1 AND building.city_id = $2
               AND building.building_type IN ('warehouse', 'silo')
               AND building.status = 'completed'`,
            [actorId, center.city_id],
          );
          const { rows: galpaoStocks } = await client.query<{
            building_id: string;
            building_type: ResidenceType;
            tile_x: number;
            tile_y: number;
            product_id: string;
            quantity: number;
          }>(
            `SELECT building.id AS building_id, building.building_type,
                    building.tile_x, building.tile_y, stock.product_id,
                    GREATEST(stock.quantity - COALESCE(reserved.quantity, 0), 0)::int AS quantity
             FROM all_buildings building
             JOIN building_input_stock stock ON stock.building_id = building.id
             LEFT JOIN LATERAL (
               SELECT COALESCE(SUM(reservation.quantity), 0)::int AS quantity
               FROM export_import_offer_reservations reservation
               JOIN export_import_offers offer
                 ON offer.id = reservation.offer_id
                AND offer.status = 'open' AND offer.remaining_quantity > 0
               WHERE reservation.source_building_id = building.id
                 AND offer.product_id = stock.product_id
             ) reserved ON TRUE
             WHERE building.created_by = $1 AND building.city_id = $2
               AND building.building_type = 'galpao'
               AND building.status = 'completed'`,
            [actorId, center.city_id],
          );
          const totals = new Map<string, number>();
          for (const stock of [...warehouseStocks, ...galpaoStocks]) {
            if (!canStoreProduct(stock.building_type, stock.product_id)) continue;
            totals.set(stock.product_id, (totals.get(stock.product_id) ?? 0) + stock.quantity);
          }
          availableStock = [...totals].map(([productId, quantity]) => ({ productId, quantity }));

          const { rows: worldRows } = await client.query<{ day: string }>(
            `SELECT to_char(world_time AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day
             FROM world_state WHERE id = 1`,
          );
          const day = worldRows[0]?.day;
          if (!day) throw new Error('O dia do relógio global não foi encontrado.');
          const { rows: workforceRows } = await client.query<{ workers: number; spent: string }>(
            `SELECT
               COALESCE((SELECT SUM(count) FROM job_assignments WHERE workplace_id = $1), 0)::int AS workers,
               COALESCE((SELECT spent FROM export_import_center_work_points
                         WHERE center_id = $1 AND day = $2::date), 0)::text AS spent`,
            [centerId, day],
          );
          const technique = (await loadAverageWorkerTechniques(client, [centerId])).get(centerId) ?? 10;
          const generated =
            (workforceRows[0]?.workers ?? 0) *
            getDailyWorkPoints(center.work_hours_per_day, RESIDENCE_STATS.health, technique);
          const spent = Number(workforceRows[0]?.spent ?? 0);
          workPoints = { available: Math.max(0, generated - spent), generated, spent };
        }
        const offers = offerRows.map((offer) => {
          const productTariff = tariffs[offer.product_id] ?? {
            exportPercent: 0,
            importPercent: 0,
          };
          return {
            id: offer.id,
            sellerCenterId: offer.seller_center_id,
            sellerCityId: offer.seller_city_id,
            sellerCityName: offer.seller_city_name,
            productId: offer.product_id,
            unitPrice: Number(offer.unit_price),
            remainingQuantity: offer.remaining_quantity,
            isOwnOffer: offer.created_by === actorId,
            importTariffPercent:
              offer.seller_city_id === center.city_id ? 0 : productTariff.importPercent,
          };
        });
        await client.query('COMMIT');
        response.json({ offers, availableStock, workPoints });
      } catch (error: unknown) {
        await client.query('ROLLBACK').catch((rollbackError: unknown) => {
          console.error('Não foi possível reverter a consulta do mercado:', rollbackError);
        });
        throw error;
      } finally {
        client.release();
      }
    })().catch((error: unknown) => {
      console.error('Não foi possível carregar o mercado de exportação e importação:', error);
      if (!response.headersSent) response.status(503).json({ error: 'export_import_market_unavailable' });
    });
  });

  app.post('/api/residential-buildings/:id/export-import/offers', requireAuth, (request, response) => {
    const centerId = request.params.id;
    const actorId = authenticatedUserIds.get(request);
    const { productId, quantity, unitPrice } = request.body ?? {};
    if (
      !residenceIdPattern.test(centerId) ||
      !actorId ||
      typeof productId !== 'string' ||
      !PRODUCTS.some((product) => product.id === productId) ||
      !Number.isSafeInteger(quantity) ||
      quantity <= 0 ||
      quantity > 1_000_000 ||
      !isCurrencyAmount(unitPrice) ||
      unitPrice < 0.01 ||
      unitPrice > MAX_WAREHOUSE_PRICE
    ) {
      response.status(400).json({ error: 'invalid_export_import_offer' });
      return;
    }
    void (async () => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
        const { rows: centerRows } = await client.query<{
          id: string;
          created_by: string;
          building_type: ResidenceType;
          status: string;
          active: boolean;
          city_id: string | null;
          tile_x: number;
          tile_y: number;
        }>(
          `SELECT id, created_by, building_type, status, active,
                  city_id, tile_x, tile_y
           FROM all_buildings WHERE id = $1 FOR UPDATE`,
          [centerId],
        );
        const center = centerRows[0];
        if (!center || center.building_type !== 'export_import_center') {
          await client.query('ROLLBACK');
          response.status(404).json({ error: 'export_import_center_not_found' });
          return;
        }
        if (center.created_by !== actorId) {
          await client.query('ROLLBACK');
          response.status(403).json({ error: 'export_import_center_not_owned' });
          return;
        }
        if (center.status !== 'completed' || !center.active || !center.city_id) {
          await client.query('ROLLBACK');
          response.status(409).json({ error: 'export_import_center_inactive' });
          return;
        }

        const { rows: warehouseStocks } = await client.query<{
          building_id: string;
          building_type: ResidenceType;
          tile_x: number;
          tile_y: number;
          quantity: number;
        }>(
          `SELECT building.id AS building_id, building.building_type,
                  building.tile_x, building.tile_y,
                  GREATEST(stock.quantity - COALESCE(reserved.quantity, 0)
                    - COALESCE(setting.minimum_stock, 0), 0)::int AS quantity
           FROM all_buildings building
           JOIN warehouse_stock stock ON stock.building_id = building.id
           LEFT JOIN warehouse_product_settings setting
             ON setting.building_id = building.id AND setting.product_id = stock.product_id
           LEFT JOIN LATERAL (
             SELECT COALESCE(SUM(reservation.quantity), 0)::int AS quantity
             FROM export_import_offer_reservations reservation
             JOIN export_import_offers offer
               ON offer.id = reservation.offer_id
              AND offer.status = 'open' AND offer.remaining_quantity > 0
             WHERE reservation.source_building_id = building.id
               AND offer.product_id = stock.product_id
           ) reserved ON TRUE
           WHERE building.created_by = $1 AND building.city_id = $2
             AND building.building_type IN ('warehouse', 'silo')
             AND building.status = 'completed'
             AND stock.product_id = $3
           FOR UPDATE OF building, stock`,
          [actorId, center.city_id, productId],
        );
        const { rows: galpaoStocks } = await client.query<{
          building_id: string;
          building_type: ResidenceType;
          tile_x: number;
          tile_y: number;
          quantity: number;
        }>(
          `SELECT building.id AS building_id, building.building_type,
                  building.tile_x, building.tile_y,
                  GREATEST(stock.quantity - COALESCE(reserved.quantity, 0), 0)::int AS quantity
           FROM all_buildings building
           JOIN building_input_stock stock ON stock.building_id = building.id
           LEFT JOIN LATERAL (
             SELECT COALESCE(SUM(reservation.quantity), 0)::int AS quantity
             FROM export_import_offer_reservations reservation
             JOIN export_import_offers offer
               ON offer.id = reservation.offer_id
              AND offer.status = 'open' AND offer.remaining_quantity > 0
             WHERE reservation.source_building_id = building.id
               AND offer.product_id = stock.product_id
           ) reserved ON TRUE
           WHERE building.created_by = $1 AND building.city_id = $2
             AND building.building_type = 'galpao'
             AND building.status = 'completed'
             AND stock.product_id = $3
           FOR UPDATE OF building, stock`,
          [actorId, center.city_id, productId],
        );
        const storageStocks: MarketStorageStock[] = [...warehouseStocks, ...galpaoStocks]
          .filter((stock) => canStoreProduct(stock.building_type, productId))
          .map((stock) => ({
            buildingId: stock.building_id,
            type: stock.building_type,
            x: stock.tile_x,
            y: stock.tile_y,
            availableQuantity: stock.quantity,
          }));
        const reservationPlan = planMarketStockReservation(
          storageStocks,
          quantity as number,
          { type: 'export_import_center', x: center.tile_x, y: center.tile_y },
        );
        if (!reservationPlan) {
          await client.query('ROLLBACK');
          response.status(409).json({ error: 'export_import_stock_insufficient' });
          return;
        }
        const offerId = randomUUID();
        await client.query(
          `INSERT INTO export_import_offers
             (id, seller_center_id, product_id, unit_price, quantity, remaining_quantity)
           VALUES ($1, $2, $3, $4, $5, $5)`,
          [offerId, centerId, productId, unitPrice, quantity],
        );
        await client.query(
          `INSERT INTO export_import_offer_reservations (offer_id, source_building_id, quantity)
           SELECT $1, reservations.building_id, reservations.quantity
           FROM UNNEST($2::uuid[], $3::integer[])
             AS reservations(building_id, quantity)`,
          [
            offerId,
            reservationPlan.map((item) => item.buildingId),
            reservationPlan.map((item) => item.quantity),
          ],
        );
        await client.query('COMMIT');
        response.status(201).json({ id: offerId, quantity });
      } catch (error: unknown) {
        await client.query('ROLLBACK').catch((rollbackError: unknown) => {
          console.error('Não foi possível reverter a publicação da oferta:', rollbackError);
        });
        throw error;
      } finally {
        client.release();
      }
    })().catch((error: unknown) => {
      console.error('Não foi possível publicar a oferta de exportação e importação:', error);
      if (!response.headersSent) response.status(503).json({ error: 'export_import_offer_unavailable' });
    });
  });

  app.delete(
    '/api/residential-buildings/:id/export-import/offers/:offerId',
    requireAuth,
    (request, response) => {
      const centerId = request.params.id;
      const offerId = request.params.offerId;
      const actorId = authenticatedUserIds.get(request);
      if (!residenceIdPattern.test(centerId) || !residenceIdPattern.test(offerId) || !actorId) {
        response.status(400).json({ error: 'invalid_export_import_offer' });
        return;
      }
      void (async () => {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
          const { rows: centerRows } = await client.query<{
            created_by: string;
            building_type: ResidenceType;
          }>(
            'SELECT created_by, building_type FROM all_buildings WHERE id = $1 FOR UPDATE',
            [centerId],
          );
          const center = centerRows[0];
          if (!center || center.building_type !== 'export_import_center') {
            await client.query('ROLLBACK');
            response.status(404).json({ error: 'export_import_center_not_found' });
            return;
          }
          if (center.created_by !== actorId) {
            await client.query('ROLLBACK');
            response.status(403).json({ error: 'export_import_center_not_owned' });
            return;
          }
          const { rows: offerRows } = await client.query<{
            remaining_quantity: number;
            status: string;
          }>(
            `SELECT remaining_quantity, status
             FROM export_import_offers
             WHERE id = $1 AND seller_center_id = $2
             FOR UPDATE`,
            [offerId, centerId],
          );
          const offer = offerRows[0];
          if (!offer) {
            await client.query('ROLLBACK');
            response.status(404).json({ error: 'export_import_offer_not_found' });
            return;
          }
          if (offer.status !== 'open' || offer.remaining_quantity <= 0) {
            await client.query('ROLLBACK');
            response.status(409).json({ error: 'export_import_offer_not_open' });
            return;
          }
          await client.query('DELETE FROM export_import_offer_reservations WHERE offer_id = $1', [offerId]);
          await client.query(
            `UPDATE export_import_offers
             SET status = 'cancelled'
             WHERE id = $1`,
            [offerId],
          );
          await client.query('COMMIT');
          response.json({ cancelled: true });
        } catch (error: unknown) {
          await client.query('ROLLBACK').catch((rollbackError: unknown) => {
            console.error('Não foi possível reverter o cancelamento da oferta:', rollbackError);
          });
          throw error;
        } finally {
          client.release();
        }
      })().catch((error: unknown) => {
        console.error('Não foi possível cancelar a oferta de exportação e importação:', error);
        if (!response.headersSent) response.status(503).json({ error: 'export_import_offer_unavailable' });
      });
    },
  );

  app.post(
    '/api/residential-buildings/:id/export-import/offers/:offerId/buy',
    requireAuth,
    (request, response) => {
      const buyerCenterId = request.params.id;
      const offerId = request.params.offerId;
      const actorId = authenticatedUserIds.get(request);
      const quantity = request.body?.quantity;
      if (
        !residenceIdPattern.test(buyerCenterId) ||
        !residenceIdPattern.test(offerId) ||
        !actorId ||
        !Number.isSafeInteger(quantity) ||
        quantity <= 0
      ) {
        response.status(400).json({ error: 'invalid_export_import_purchase' });
        return;
      }
      void (async () => {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
          const { rows: offerRows } = await client.query<{
            seller_center_id: string;
            product_id: string;
            unit_price: string;
            remaining_quantity: number;
            status: string;
          }>(
            `SELECT seller_center_id, product_id, unit_price::text,
                    remaining_quantity, status
             FROM export_import_offers WHERE id = $1 FOR UPDATE`,
            [offerId],
          );
          const offer = offerRows[0];
          if (!offer) {
            await client.query('ROLLBACK');
            response.status(404).json({ error: 'export_import_offer_not_found' });
            return;
          }
          if (offer.status !== 'open' || offer.remaining_quantity <= 0) {
            await client.query('ROLLBACK');
            response.status(409).json({ error: 'export_import_offer_not_open' });
            return;
          }
          if (quantity > offer.remaining_quantity) {
            await client.query('ROLLBACK');
            response.status(409).json({
              error: 'export_import_quantity_exceeded',
              remainingQuantity: offer.remaining_quantity,
            });
            return;
          }

          const centerIds = [...new Set([buyerCenterId, offer.seller_center_id])].sort();
          const { rows: centerRows } = await client.query<{
            id: string;
            created_by: string;
            building_type: ResidenceType;
            building_number: number;
            status: string;
            active: boolean;
            city_id: string | null;
            tile_x: number;
            tile_y: number;
            work_hours_per_day: number;
            city_name: string | null;
            import_export_tariffs: unknown;
          }>(
            `SELECT center.id, center.created_by, center.building_type,
                    center.building_number, center.status, center.active,
                    center.city_id, center.tile_x, center.tile_y,
                    center.work_hours_per_day, city.name AS city_name,
                    city.import_export_tariffs
             FROM all_buildings center
             LEFT JOIN city_assemblies city ON city.id = center.city_id
             WHERE center.id = ANY($1::uuid[])
             ORDER BY center.id
             FOR UPDATE OF center`,
            [centerIds],
          );
          const buyer = centerRows.find((center) => center.id === buyerCenterId);
          const seller = centerRows.find((center) => center.id === offer.seller_center_id);
          if (
            !buyer ||
            buyer.building_type !== 'export_import_center' ||
            !buyer.city_id ||
            !buyer.city_name
          ) {
            await client.query('ROLLBACK');
            response.status(404).json({ error: 'export_import_center_not_found' });
            return;
          }
          if (buyer.created_by !== actorId) {
            await client.query('ROLLBACK');
            response.status(403).json({ error: 'export_import_center_not_owned' });
            return;
          }
          if (
            buyer.status !== 'completed' ||
            !buyer.active ||
            !seller ||
            seller.building_type !== 'export_import_center' ||
            !seller.city_id ||
            !seller.city_name ||
            seller.status !== 'completed' ||
            !seller.active
          ) {
            await client.query('ROLLBACK');
            response.status(409).json({ error: 'export_import_center_inactive' });
            return;
          }
          if (seller.created_by === actorId) {
            await client.query('ROLLBACK');
            response.status(409).json({ error: 'export_import_self_trade' });
            return;
          }
          const product = PRODUCTS.find((item) => item.id === offer.product_id);
          if (!product) throw new Error(`O produto ${offer.product_id} da oferta não existe.`);
          const sellerTariffs = parseImportExportTariffs(seller.import_export_tariffs);
          const buyerTariffs = parseImportExportTariffs(buyer.import_export_tariffs);
          if (!sellerTariffs || !buyerTariffs) {
            throw new Error('As tarifas municipais atuais da compra são inválidas.');
          }
          const crossCity = seller.city_id !== buyer.city_id;
          const amounts = getMarketTradeAmounts({
            quantity,
            unitPrice: Number(offer.unit_price),
            exportTariffPercent: sellerTariffs[offer.product_id]?.exportPercent ?? 0,
            importTariffPercent: buyerTariffs[offer.product_id]?.importPercent ?? 0,
            isCrossCity: crossCity,
          });

          const { rows: worldRows } = await client.query<{ day: string }>(
            `SELECT to_char(world_time AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day
             FROM world_state WHERE id = 1 FOR UPDATE`,
          );
          const day = worldRows[0]?.day;
          if (!day) throw new Error('O dia do relógio global não foi encontrado.');

          const { rows: reservationRows } = await client.query<{
            source_building_id: string;
            quantity: number;
            building_type: ResidenceType;
            tile_x: number;
            tile_y: number;
            city_id: string | null;
            created_by: string;
          }>(
            `SELECT reservation.source_building_id, reservation.quantity,
                    source.building_type, source.tile_x, source.tile_y,
                    source.city_id, source.created_by
             FROM export_import_offer_reservations reservation
             JOIN all_buildings source ON source.id = reservation.source_building_id
             WHERE reservation.offer_id = $1
             FOR UPDATE OF reservation, source`,
            [offerId],
          );
          const reservedQuantity = reservationRows.reduce((sum, row) => sum + row.quantity, 0);
          if (reservedQuantity !== offer.remaining_quantity || reservedQuantity < quantity) {
            await client.query('ROLLBACK');
            response.status(409).json({ error: 'export_import_reserved_stock_unavailable' });
            return;
          }
          const sourcePlan = reservationRows
            .filter(
              (row) =>
                row.created_by === seller.created_by &&
                row.city_id === seller.city_id &&
                row.building_type !== 'export_import_center',
            )
            .map((row) => ({
              row,
              distance: getBuildingDistance(
                { type: row.building_type, x: row.tile_x, y: row.tile_y },
                { type: 'export_import_center', x: seller.tile_x, y: seller.tile_y },
              ),
            }))
            .sort((first, second) =>
              first.distance - second.distance ||
              first.row.source_building_id.localeCompare(second.row.source_building_id),
            );
          let remainingToShip = quantity as number;
          let sellerTransportWorkPoints = 0;
          const sourceWithdrawals: { buildingId: string; type: ResidenceType; quantity: number }[] = [];
          for (const source of sourcePlan) {
            if (remainingToShip <= 0) break;
            const moved = Math.min(source.row.quantity, remainingToShip);
            sourceWithdrawals.push({
              buildingId: source.row.source_building_id,
              type: source.row.building_type,
              quantity: moved,
            });
            sellerTransportWorkPoints += getMarketTransportWorkPoints(
              offer.product_id,
              moved,
              source.distance,
            );
            remainingToShip -= moved;
          }
          if (remainingToShip > 0) {
            await client.query('ROLLBACK');
            response.status(409).json({ error: 'export_import_reserved_stock_unavailable' });
            return;
          }

          const centerDistance = getBuildingDistance(
            { type: 'export_import_center', x: seller.tile_x, y: seller.tile_y },
            { type: 'export_import_center', x: buyer.tile_x, y: buyer.tile_y },
          );
          const buyerCenterTransportWorkPoints = getMarketTransportWorkPoints(
            offer.product_id,
            quantity,
            centerDistance,
          );

          const { rows: destinationRows } = await client.query<{
            id: string;
            building_type: ResidenceType;
            building_number: number;
            tile_x: number;
            tile_y: number;
          }>(
            `SELECT id, building_type, building_number, tile_x, tile_y
             FROM all_buildings
             WHERE created_by = $1 AND city_id = $2
               AND status = 'completed'
               AND building_type IN ('warehouse', 'silo', 'galpao')
             ORDER BY id
             FOR UPDATE`,
            [buyer.created_by, buyer.city_id],
          );
          const destinationIds = destinationRows.map((item) => item.id);
          const destinationStock = new Map<string, Map<string, number>>();
          if (destinationIds.length > 0) {
            for (const id of destinationIds) destinationStock.set(id, new Map());
            const directIds = destinationRows
              .filter((building) => isStorageBuilding(building.building_type))
              .map((building) => building.id);
            const extensionIds = destinationRows
              .filter((building) => isWarehouseExtension(building.building_type))
              .map((building) => building.id);
            if (directIds.length > 0) {
              const { rows: stocks } = await client.query<{
                building_id: string;
                product_id: string;
                quantity: number;
              }>(
                `SELECT building_id, product_id, quantity
                 FROM warehouse_stock
                 WHERE building_id = ANY($1::uuid[])
                 FOR UPDATE`,
                [directIds],
              );
              for (const stock of stocks) {
                destinationStock.get(stock.building_id)?.set(stock.product_id, stock.quantity);
              }
            }
            if (extensionIds.length > 0) {
              const { rows: stocks } = await client.query<{
                building_id: string;
                product_id: string;
                quantity: number;
              }>(
                `SELECT building_id, product_id, quantity
                 FROM building_input_stock
                 WHERE building_id = ANY($1::uuid[])
                 FOR UPDATE`,
                [extensionIds],
              );
              for (const stock of stocks) {
                destinationStock.get(stock.building_id)?.set(stock.product_id, stock.quantity);
              }
            }
          }
          const { rows: destinationSettings } = destinationIds.length > 0
            ? await client.query<{ building_id: string; maximum_stock: number | null }>(
                `SELECT building_id, maximum_stock
                 FROM warehouse_product_settings
                 WHERE building_id = ANY($1::uuid[]) AND product_id = $2`,
                [destinationIds, offer.product_id],
              )
            : { rows: [] as { building_id: string; maximum_stock: number | null }[] };
          const maximumByDestination = new Map(
            destinationSettings.map((setting) => [setting.building_id, setting.maximum_stock]),
          );
          const eligibleDestinations = destinationRows.flatMap((destination) => {
            if (!canStoreProduct(destination.building_type, offer.product_id)) return [];
            const definition = RESIDENCES[destination.building_type];
            const stocks = destinationStock.get(destination.id) ?? new Map<string, number>();
            const currentProductQuantity = stocks.get(offer.product_id) ?? 0;
            const usedVolume = [...stocks].reduce((total, [productId, stockQuantity]) => {
              const stockProduct = PRODUCTS.find((entry) => entry.id === productId);
              return total + stockQuantity * (stockProduct?.volumeM3 ?? 0);
            }, 0);
            const physicalCapacity = Math.max(
              0,
              Math.floor(
                ((definition.storageCapacityM3 ?? 0) - usedVolume) / product.volumeM3 + 1e-9,
              ),
            );
            const perProductMaximum =
              maximumByDestination.get(destination.id) ??
              definition.inputCapacities?.[offer.product_id] ??
              null;
            const productCapacity =
              perProductMaximum === null
                ? Number.POSITIVE_INFINITY
                : Math.max(0, perProductMaximum - currentProductQuantity);
            const freeCapacity = Math.min(physicalCapacity, productCapacity);
            return freeCapacity >= quantity
              ? [{
                  ...destination,
                  freeCapacity,
                  distance: getBuildingDistance(
                    { type: 'export_import_center', x: buyer.tile_x, y: buyer.tile_y },
                    {
                      type: destination.building_type,
                      x: destination.tile_x,
                      y: destination.tile_y,
                    },
                  ),
                }]
              : [];
          }).sort((first, second) =>
            first.distance - second.distance || first.id.localeCompare(second.id),
          );
          const destination = eligibleDestinations[0];
          if (!destination) {
            await client.query('ROLLBACK');
            response.status(409).json({ error: 'export_import_destination_capacity' });
            return;
          }
          const buyerDeliveryWorkPoints = getMarketTransportWorkPoints(
            offer.product_id,
            quantity,
            destination.distance,
          );
          const buyerTransportWorkPoints = buyerCenterTransportWorkPoints + buyerDeliveryWorkPoints;

          const averageTechniques = await loadAverageWorkerTechniques(client, centerIds);
          const { rows: workforceRows } = await client.query<{
            center_id: string;
            work_hours_per_day: number;
            workers: number;
            spent: string;
          }>(
            `SELECT center.id AS center_id, center.work_hours_per_day,
                    COALESCE((SELECT SUM(count) FROM job_assignments
                              WHERE workplace_id = center.id), 0)::int AS workers,
                    COALESCE((SELECT spent FROM export_import_center_work_points
                              WHERE center_id = center.id AND day = $2::date), 0)::text AS spent
             FROM all_buildings center
             WHERE center.id = ANY($1::uuid[])`,
            [centerIds, day],
          );
          const workPointBudget = new Map(
            workforceRows.map((workforce) => {
              const generated =
                workforce.workers *
                getDailyWorkPoints(
                  workforce.work_hours_per_day,
                  RESIDENCE_STATS.health,
                  averageTechniques.get(workforce.center_id) ?? 10,
                );
              const spent = Number(workforce.spent);
              return [workforce.center_id, { generated, spent }];
            }),
          );
          const sellerBudget = workPointBudget.get(seller.id);
          const buyerBudget = workPointBudget.get(buyer.id);
          if (
            !sellerBudget ||
            !buyerBudget ||
            sellerBudget.spent + sellerTransportWorkPoints > sellerBudget.generated + 1e-8 ||
            buyerBudget.spent + buyerTransportWorkPoints > buyerBudget.generated + 1e-8
          ) {
            await client.query('ROLLBACK');
            response.status(409).json({ error: 'export_import_work_points_insufficient' });
            return;
          }

          const { rowCount: buyerDebited } = await client.query(
            `UPDATE player_wallets
             SET balance = balance - $2::numeric
             WHERE user_id = $1 AND balance >= $2::numeric`,
            [actorId, amounts.buyerTotal],
          );
          if (buyerDebited !== 1) {
            await client.query('ROLLBACK');
            response.status(409).json({ error: 'insufficient_funds' });
            return;
          }
          const { rowCount: sellerCredited } = await client.query(
            'UPDATE player_wallets SET balance = balance + $2::numeric WHERE user_id = $1',
            [seller.created_by, amounts.sellerNet],
          );
          if (sellerCredited !== 1) {
            throw new Error(`A carteira do vendedor ${seller.created_by} não foi encontrada.`);
          }
          const creditCityTariff = async (cityId: string, amount: number) => {
            if (amount <= 0) return;
            const { rows: accountRows } = await client.query<{ account_id: string }>(
              `UPDATE city_assemblies city
               SET treasury_balance = city.treasury_balance + $2::numeric
               FROM municipality_accounts account
               WHERE city.id = $1 AND account.city_id = city.id
               RETURNING account.account_id`,
              [cityId, amount],
            );
            const accountId = accountRows[0]?.account_id;
            if (!accountId) throw new Error(`A conta municipal da cidade ${cityId} não foi encontrada.`);
            const { rowCount } = await client.query(
              'UPDATE player_wallets SET balance = balance + $2::numeric WHERE user_id = $1',
              [accountId, amount],
            );
            if (rowCount !== 1) throw new Error(`A carteira municipal ${accountId} não foi encontrada.`);
          };
          if (crossCity) {
            await creditCityTariff(seller.city_id, amounts.exportTariff);
            await creditCityTariff(buyer.city_id, amounts.importTariff);
          }

          for (const withdrawal of sourceWithdrawals) {
            const query = isWarehouseExtension(withdrawal.type)
              ? `UPDATE building_input_stock
                 SET quantity = quantity - $3
                 WHERE building_id = $1 AND product_id = $2 AND quantity >= $3`
              : `UPDATE warehouse_stock
                 SET quantity = quantity - $3
                 WHERE building_id = $1 AND product_id = $2 AND quantity >= $3`;
            const { rowCount } = await client.query(query, [
              withdrawal.buildingId,
              offer.product_id,
              withdrawal.quantity,
            ]);
            if (rowCount !== 1) {
              await client.query('ROLLBACK');
              response.status(409).json({ error: 'export_import_reserved_stock_unavailable' });
              return;
            }
            const { rowCount: reservationDeleted } = await client.query(
              `DELETE FROM export_import_offer_reservations
               WHERE offer_id = $1 AND source_building_id = $2 AND quantity = $3`,
              [offerId, withdrawal.buildingId, withdrawal.quantity],
            );
            const { rowCount: reservationUpdated } = reservationDeleted === 0
              ? await client.query(
                  `UPDATE export_import_offer_reservations
                   SET quantity = quantity - $3
                   WHERE offer_id = $1 AND source_building_id = $2 AND quantity > $3`,
                  [offerId, withdrawal.buildingId, withdrawal.quantity],
                )
              : { rowCount: 1 };
            if (reservationUpdated !== 1) {
              throw new Error(`A reserva do produto ${offer.product_id} foi alterada durante a compra.`);
            }
          }
          const { rowCount: destinationUpdated } = isWarehouseExtension(destination.building_type)
            ? await client.query(
                `INSERT INTO building_input_stock (building_id, product_id, quantity)
                 VALUES ($1, $2, $3)
                 ON CONFLICT (building_id, product_id) DO UPDATE
                 SET quantity = building_input_stock.quantity + EXCLUDED.quantity`,
                [destination.id, offer.product_id, quantity],
              )
            : await client.query(
                `INSERT INTO warehouse_stock (building_id, product_id, quantity)
                 VALUES ($1, $2, $3)
                 ON CONFLICT (building_id, product_id) DO UPDATE
                 SET quantity = warehouse_stock.quantity + EXCLUDED.quantity`,
                [destination.id, offer.product_id, quantity],
              );
          if (destinationUpdated !== 1) {
            throw new Error('Não foi possível entregar o produto ao depósito de destino.');
          }
          await client.query(
            `UPDATE export_import_offers
             SET remaining_quantity = remaining_quantity - $2,
                 status = CASE WHEN remaining_quantity - $2 = 0 THEN 'filled' ELSE 'open' END
             WHERE id = $1`,
            [offerId, quantity],
          );
          await client.query(
            `INSERT INTO export_import_center_work_points (center_id, day, spent)
             VALUES ($1, $2::date, $3)
             ON CONFLICT (center_id, day) DO UPDATE
             SET spent = export_import_center_work_points.spent + EXCLUDED.spent`,
            [seller.id, day, sellerTransportWorkPoints],
          );
          await client.query(
            `INSERT INTO export_import_center_work_points (center_id, day, spent)
             VALUES ($1, $2::date, $3)
             ON CONFLICT (center_id, day) DO UPDATE
             SET spent = export_import_center_work_points.spent + EXCLUDED.spent`,
            [buyer.id, day, buyerTransportWorkPoints],
          );
          await client.query(
            `INSERT INTO export_import_trades
               (id, offer_id, seller_center_id, buyer_center_id, destination_building_id,
                product_id, quantity, unit_price, export_tariff, import_tariff,
                seller_transport_work_points, buyer_transport_work_points)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
            [
              randomUUID(),
              offerId,
              seller.id,
              buyer.id,
              destination.id,
              offer.product_id,
              quantity,
              Number(offer.unit_price),
              amounts.exportTariff,
              amounts.importTariff,
              sellerTransportWorkPoints,
              buyerTransportWorkPoints,
            ],
          );
          await client.query('COMMIT');
          response.json({
            quantity,
            buyerTotal: amounts.buyerTotal,
            sellerNet: amounts.sellerNet,
            exportTariff: amounts.exportTariff,
            importTariff: amounts.importTariff,
            destinationName: getResidentialBuildingName(
              destination.building_type,
              destination.building_number,
            ),
          });
          void publishCities().catch((publishError: unknown) => {
            console.error('A compra foi concluída, mas o estoque do mundo não foi atualizado:', publishError);
          });
        } catch (error: unknown) {
          await client.query('ROLLBACK').catch((rollbackError: unknown) => {
            console.error('Não foi possível reverter a compra no mercado:', rollbackError);
          });
          throw error;
        } finally {
          client.release();
        }
      })().catch((error: unknown) => {
        console.error('Não foi possível comprar a oferta de exportação e importação:', error);
        if (!response.headersSent) response.status(503).json({ error: 'export_import_purchase_unavailable' });
      });
    },
  );

  app.get('/api/residential-buildings/:id/warehouse', requireAuth, (request, response) => {
    if (!residenceIdPattern.test(request.params.id)) {
      response.status(400).json({ error: 'invalid_residence' });
      return;
    }
    const userId = authenticatedUserIds.get(request);
    if (!userId) {
      response.status(401).json({ error: 'unauthorized' });
      return;
    }

    void pool
      .query<{ building_type: string; tile_x: number; tile_y: number; city_id: string }>(
        'SELECT building_type, tile_x, tile_y, city_id FROM all_buildings WHERE id = $1',
        [request.params.id],
      )
      .then(async ({ rows }) => {
        if (!rows[0]) {
          response.status(404).json({ error: 'residence_not_found' });
          return;
        }
        if (!isStorageBuilding(rows[0].building_type)) {
          response.status(400).json({ error: 'not_a_warehouse' });
          return;
        }
        const settings = await pool.query<{
          product_id: string;
          minimum_stock: number;
          maximum_stock: number | null;
          price: number;
          mode: 'sell' | 'buy';
        }>(
          `SELECT product_id, minimum_stock, maximum_stock, price, mode
           FROM warehouse_product_settings WHERE building_id = $1`,
          [request.params.id],
        );
        const automation = await pool.query<{
          collector_active: boolean;
          supplier_active: boolean;
          equalization_active: boolean;
        }>(
          `SELECT collector_active, supplier_active, equalization_active
           FROM warehouse_automation_settings WHERE building_id = $1`,
          [request.params.id],
        );
        const stockRows = await pool.query<{ product_id: string; quantity: number }>(
          'SELECT product_id, quantity FROM warehouse_stock WHERE building_id = $1',
          [request.params.id],
        );
        const galpaoStockRows = await pool.query<{
          building_id: string;
          product_id: string | null;
          quantity: number | null;
        }>(
          `SELECT galpao.id AS building_id, stock.product_id, stock.quantity
           FROM building_warehouse_links link
           JOIN all_buildings galpao
             ON galpao.id = link.building_id
            AND galpao.building_type = 'galpao'
            AND galpao.status = 'completed'
           JOIN all_buildings warehouse
             ON warehouse.id = link.warehouse_id
            AND warehouse.building_type = 'warehouse'
            AND warehouse.status = 'completed'
            AND warehouse.created_by = galpao.created_by
           LEFT JOIN building_input_stock stock
             ON stock.building_id = galpao.id
            AND stock.product_id = ANY($2::text[])
           WHERE link.warehouse_id = $1
           ORDER BY galpao.id, stock.product_id`,
          [request.params.id, RESIDENCES.galpao.allowedStorageProductIds],
        );
        const combinedStock = new Map(
          stockRows.rows.map((row) => [row.product_id, row.quantity]),
        );
        const galpaoStock = new Map<string, number>();
        for (const row of galpaoStockRows.rows) {
          if (row.product_id === null || row.quantity === null) continue;
          galpaoStock.set(
            row.product_id,
            (galpaoStock.get(row.product_id) ?? 0) + row.quantity,
          );
          combinedStock.set(
            row.product_id,
            (combinedStock.get(row.product_id) ?? 0) + row.quantity,
          );
        }
        const linkedGalpaoCount = new Set(
          galpaoStockRows.rows.map((row) => row.building_id),
        ).size;
        const demandRows = await pool.query<{ day: string; demand: number }>(
          `SELECT to_char(day, 'YYYY-MM-DD') AS day, demand FROM warehouse_demand
           WHERE building_id = $1 AND day > (SELECT (world_time AT TIME ZONE 'UTC')::date FROM world_state WHERE id = 1) - 30
           ORDER BY day DESC`,
          [request.params.id],
        );
        const averagePriceRows = await pool.query<{ product_id: string; average_price: number }>(
          `SELECT setting.product_id,
                  SUM(setting.price::numeric * GREATEST(
                    COALESCE(stock.quantity, 0) + COALESCE(linked_stock.quantity, 0)
                      - setting.minimum_stock,
                    0
                  )) / NULLIF(SUM(GREATEST(
                    COALESCE(stock.quantity, 0) + COALESCE(linked_stock.quantity, 0)
                      - setting.minimum_stock,
                    0
                  )), 0) AS average_price
           FROM all_buildings AS seller
           JOIN warehouse_product_settings AS setting ON setting.building_id = seller.id
           LEFT JOIN warehouse_stock AS stock
             ON stock.building_id = seller.id AND stock.product_id = setting.product_id
           LEFT JOIN LATERAL (
             SELECT COALESCE(SUM(galpao_stock.quantity), 0) AS quantity
             FROM building_warehouse_links link
             JOIN all_buildings galpao
               ON galpao.id = link.building_id
              AND galpao.building_type = 'galpao'
              AND galpao.status = 'completed'
              AND galpao.created_by = seller.created_by
             LEFT JOIN building_input_stock galpao_stock
               ON galpao_stock.building_id = galpao.id
              AND galpao_stock.product_id = setting.product_id
             WHERE link.warehouse_id = seller.id
           ) linked_stock ON true
           WHERE seller.building_type IN ('warehouse', 'silo')
             AND seller.status = 'completed'
             AND setting.mode = 'sell'
             AND POWER(seller.tile_x - $1, 2) + POWER(seller.tile_y - $2, 2) <= 3600
           GROUP BY setting.product_id
           HAVING SUM(GREATEST(
             COALESCE(stock.quantity, 0) + COALESCE(linked_stock.quantity, 0)
               - setting.minimum_stock,
             0
           )) > 0`,
          [rows[0].tile_x, rows[0].tile_y],
        );
        const [productCostRows, marketPriceRows] = await Promise.all([
          pool.query<{ product_id: string; unit_cost: number }>(
            `SELECT product_id, unit_cost::float8 AS unit_cost
             FROM player_product_costs
             WHERE user_id = $1`,
            [userId],
          ),
          pool.query<{ product_id: string; average_price: number }>(
            `SELECT settings.product_id, AVG(settings.price)::float8 AS average_price
             FROM warehouse_product_settings settings
             JOIN all_buildings building ON building.id = settings.building_id
             WHERE settings.mode = 'sell'
               AND settings.price > 0
               AND building.city_id = $1
             GROUP BY settings.product_id`,
            [rows[0].city_id],
          ),
        ]);
        const productCosts = new Map(
          productCostRows.rows.map((row) => [row.product_id, Number(row.unit_cost)]),
        );
        const marketPrices = new Map(
          marketPriceRows.rows.map((row) => [row.product_id, Number(row.average_price)]),
        );
        response.json({
          demand: {
            lastDay: demandRows.rows[0]?.day ?? null,
            last: demandRows.rows[0]?.demand ?? 0,
            monthAverage: demandRows.rows.reduce((sum, row) => sum + row.demand, 0) / 30,
          },
          settings: settings.rows.map((row) => ({
            productId: row.product_id,
            minimumStock: row.minimum_stock,
            maximumStock: row.maximum_stock,
            price: row.price,
            mode: row.mode,
          })),
          automation: {
            collectorActive: automation.rows[0]?.collector_active ?? false,
            supplierActive:
              supportsWarehouseSupplier(rows[0].building_type) &&
              (automation.rows[0]?.supplier_active ?? false),
            equalizationActive: automation.rows[0]?.equalization_active ?? false,
          },
          stock: [...combinedStock].map(([productId, quantity]) => ({ productId, quantity })),
          galpaoStock: [...galpaoStock].map(([productId, quantity]) => ({ productId, quantity })),
          linkedGalpaoCount,
          averagePrices: averagePriceRows.rows.map((row) => ({
            productId: row.product_id,
            averagePrice: Number(row.average_price),
          })),
          estimatedUnitCosts: PRODUCTS.map((product) => ({
            productId: product.id,
            unitCost: getEstimatedInventoryUnitCost(product.id, productCosts, marketPrices),
          })),
        });
      })
      .catch((error: unknown) => {
        console.error('Não foi possível consultar o armazém:', error);
        response.status(503).json({ error: 'residence_unavailable' });
      });
  });
  app.post('/api/residential-buildings/:id/warehouse/suppliers', requireAuth, (request, response) => {
    const userId = authenticatedUserIds.get(request);
    if (!residenceIdPattern.test(request.params.id)) {
      response.status(400).json({ error: 'invalid_residence' });
      return;
    }
    if (!userId) {
      response.status(401).json({ error: 'unauthorized' });
      return;
    }

    void (async () => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
        const { rows: targetRows } = await client.query<WarehouseTradeBuildingRow & { status: string; active: boolean }>(
          `SELECT b.id, b.building_type, b.created_by,
                  account.mayor_user_id AS municipality_mayor_id,
                  b.status, b.active, b.tile_x, b.tile_y,
                  b.work_hours_per_day,
                  COALESCE((SELECT SUM(count) FROM job_assignments j WHERE j.workplace_id = b.id), 0)::int AS workers
           FROM all_buildings b
           LEFT JOIN municipality_accounts account ON account.account_id = b.created_by
           WHERE b.id = $1`,
          [request.params.id],
        );
        const target = targetRows[0];
        if (!target || !target.active || !isStorageBuilding(target.building_type)) {
          await client.query('ROLLBACK');
          response.status(404).json({ error: 'warehouse_not_found' });
          return;
        }
        if (target.created_by !== userId) {
          await client.query('ROLLBACK');
          response.status(403).json({ error: 'residence_not_owned' });
          return;
        }
        if (target.status !== 'completed') {
          await client.query('ROLLBACK');
          response.status(409).json({ error: 'warehouse_not_completed' });
          return;
        }

        const { rows: warehouseRows } = await client.query<WarehouseTradeBuildingRow>(
          `SELECT b.id, b.created_by, account.mayor_user_id AS municipality_mayor_id,
                  b.building_type, b.tile_x, b.tile_y, b.work_hours_per_day,
                  COALESCE((SELECT SUM(count) FROM job_assignments j WHERE j.workplace_id = b.id), 0)::int AS workers
           FROM all_buildings b
           LEFT JOIN municipality_accounts account ON account.account_id = b.created_by
           WHERE b.building_type IN ('warehouse', 'silo') AND b.status = 'completed'
             AND b.active = TRUE
             AND (b.id = $1 OR (ABS(b.tile_x - $2) <= $4 AND ABS(b.tile_y - $3) <= $4))`,
          [target.id, target.tile_x, target.tile_y, LINK_RADIUS],
        );
        const warehouseIds = warehouseRows.map((row) => row.id);
        const { rows: worldRows } = await client.query<{ day: string }>(
          "SELECT (world_time AT TIME ZONE 'UTC')::date::text AS day FROM world_state WHERE id = 1",
        );
        const day = worldRows[0]?.day;
        if (!day) throw new Error('O relógio do mundo não está disponível para registrar a compra.');
        const workPointsSpentByWarehouse = await loadWarehouseDemandByDay(
          client,
          warehouseIds,
          day,
        );
        const averageTechniques = await loadAverageWorkerTechniques(client, warehouseIds);
        const { rows: stockRows } = await client.query<WarehouseTradeStockRow>(
          `SELECT stock.building_id, stock.product_id,
                  GREATEST(stock.quantity - COALESCE(reserved.quantity, 0), 0)::int AS quantity
           FROM warehouse_stock stock
           LEFT JOIN LATERAL (
             SELECT COALESCE(SUM(reservation.quantity), 0)::int AS quantity
             FROM export_import_offer_reservations reservation
             JOIN export_import_offers offer
               ON offer.id = reservation.offer_id
              AND offer.status = 'open' AND offer.remaining_quantity > 0
             WHERE reservation.source_building_id = stock.building_id
               AND offer.product_id = stock.product_id
           ) reserved ON TRUE
           WHERE stock.building_id = ANY($1::uuid[])`,
          [warehouseIds],
        );
        const { rows: extensionStockRows } = await client.query<WarehouseTradeExtensionStockRow>(
          `SELECT link.warehouse_id, galpao.id AS building_id,
                  galpao.tile_x, galpao.tile_y, stock.product_id,
                  GREATEST(stock.quantity - COALESCE(reserved.quantity, 0), 0)::int AS quantity
           FROM building_warehouse_links link
           JOIN all_buildings galpao ON galpao.id = link.building_id
           JOIN all_buildings warehouse ON warehouse.id = link.warehouse_id
           JOIN building_input_stock stock ON stock.building_id = galpao.id
           LEFT JOIN LATERAL (
             SELECT COALESCE(SUM(reservation.quantity), 0)::int AS quantity
             FROM export_import_offer_reservations reservation
             JOIN export_import_offers offer
               ON offer.id = reservation.offer_id
              AND offer.status = 'open' AND offer.remaining_quantity > 0
             WHERE reservation.source_building_id = galpao.id
               AND offer.product_id = stock.product_id
           ) reserved ON TRUE
           WHERE link.warehouse_id = ANY($1::uuid[])
             AND galpao.building_type = 'galpao'
             AND galpao.status = 'completed'
             AND warehouse.building_type = 'warehouse'
             AND warehouse.status = 'completed'
             AND warehouse.created_by = galpao.created_by`,
          [warehouseIds],
        );
        const { rows: settingRows } = await client.query<WarehouseTradeSettingRow>(
          'SELECT building_id, product_id, minimum_stock, maximum_stock, price, mode FROM warehouse_product_settings WHERE building_id = ANY($1::uuid[])',
          [warehouseIds],
        );
        const tradeWarehouses = mapWarehouseTradeWarehouses(
          warehouseRows,
          stockRows,
          settingRows,
          averageTechniques,
          workPointsSpentByWarehouse,
          extensionStockRows,
        );
        const trades = planWarehouseTrades(tradeWarehouses, target.id);
        const ownerOf = new Map(warehouseRows.map((row) => [row.id, row.created_by]));
        if (trades.length > 0) await applyWarehouseTrades(client, trades, ownerOf, day);
        await client.query('COMMIT');
        response.json({ trades });
      } catch (error) {
        await client.query('ROLLBACK').catch((rollbackError: unknown) => {
          console.error('Não foi possível reverter a busca de fornecedores:', rollbackError);
        });
        throw error;
      } finally {
        client.release();
      }
    })().catch((error: unknown) => {
      console.error('Não foi possível procurar fornecedores para o armazém:', error);
      response.status(503).json({ error: 'warehouse_purchase_unavailable' });
    });
  });
  app.put('/api/residential-buildings/:id/warehouse', requireAuth, (request, response) => {
    const userId = authenticatedUserIds.get(request);
    const setting = parseWarehouseSetting(request.body);
    if (!residenceIdPattern.test(request.params.id) || !setting) {
      response.status(400).json({ error: 'invalid_warehouse_setting' });
      return;
    }
    if (!userId) {
      response.status(401).json({ error: 'unauthorized' });
      return;
    }

    void pool
      .query<{ building_type: string; created_by: string; status: string }>(
        'SELECT building_type, created_by, status FROM all_buildings WHERE id = $1',
        [request.params.id],
      )
      .then(async ({ rows }) => {
        const building = rows[0];
        if (!building) {
          response.status(404).json({ error: 'residence_not_found' });
          return;
        }
        if (!isStorageBuilding(building.building_type) || building.status !== 'completed') {
          response.status(400).json({ error: 'not_a_warehouse' });
          return;
        }
        if (!canStoreProduct(building.building_type, setting.productId)) {
          response.status(400).json({ error: 'invalid_warehouse_product' });
          return;
        }
        if (building.created_by !== userId) {
          response.status(403).json({ error: 'residence_not_owned' });
          return;
        }
        await pool.query(
          `INSERT INTO warehouse_product_settings
             (building_id, product_id, minimum_stock, maximum_stock, price, mode)
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (building_id, product_id)
           DO UPDATE SET minimum_stock = EXCLUDED.minimum_stock,
                         maximum_stock = EXCLUDED.maximum_stock,
                         price = EXCLUDED.price, mode = EXCLUDED.mode`,
          [
            request.params.id,
            setting.productId,
            setting.minimumStock,
            setting.maximumStock,
            setting.price,
            setting.mode,
          ],
        );
        response.json(setting);
      })
      .catch((error: unknown) => {
        console.error('Não foi possível salvar a configuração do armazém:', error);
        response.status(503).json({ error: 'residence_unavailable' });
      });
  });
  app.put('/api/residential-buildings/:id/warehouse/automation', requireAuth, (request, response) => {
    const userId = authenticatedUserIds.get(request);
    const automation = parseWarehouseAutomationSettings(request.body);
    if (!residenceIdPattern.test(request.params.id) || !automation) {
      response.status(400).json({ error: 'invalid_warehouse_automation' });
      return;
    }
    if (!userId) {
      response.status(401).json({ error: 'unauthorized' });
      return;
    }

    void pool
      .query<{ building_type: string; created_by: string; status: string }>(
        'SELECT building_type, created_by, status FROM all_buildings WHERE id = $1',
        [request.params.id],
      )
      .then(async ({ rows }) => {
        const building = rows[0];
        if (!building) {
          response.status(404).json({ error: 'residence_not_found' });
          return;
        }
        if (!isStorageBuilding(building.building_type) || building.status !== 'completed') {
          response.status(400).json({ error: 'not_a_warehouse' });
          return;
        }
        if (building.created_by !== userId) {
          response.status(403).json({ error: 'residence_not_owned' });
          return;
        }
        if (automation.supplierActive && !supportsWarehouseSupplier(building.building_type)) {
          response.status(400).json({ error: 'supplier_not_available_for_building' });
          return;
        }
        await pool.query(
          `INSERT INTO warehouse_automation_settings
             (building_id, collector_active, supplier_active, equalization_active)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (building_id)
           DO UPDATE SET collector_active = EXCLUDED.collector_active,
                         supplier_active = EXCLUDED.supplier_active,
                         equalization_active = EXCLUDED.equalization_active`,
          [
            request.params.id,
            automation.collectorActive,
            automation.supplierActive,
            automation.equalizationActive,
          ],
        );
        response.json(automation);
      })
      .catch((error: unknown) => {
        console.error('Não foi possível salvar a automação do armazém:', error);
        response.status(503).json({ error: 'residence_unavailable' });
      });
  });
  app.get('/api/residential-buildings/:id/stock-upgrades', requireAuth, (request, response) => {
    const userId = authenticatedUserIds.get(request);
    if (!residenceIdPattern.test(request.params.id)) {
      response.status(400).json({ error: 'invalid_residence' });
      return;
    }
    if (!userId) {
      response.status(401).json({ error: 'unauthorized' });
      return;
    }
    void (async () => {
      const client = await pool.connect();
      try {
        const { rows } = await client.query<ResidentialBuildingRow & { created_by: string }>(
          `SELECT ${ALL_BUILDING_COLUMNS}, created_by
           FROM all_buildings WHERE id = $1`,
          [request.params.id],
        );
        const building = rows[0];
        if (!building) {
          response.status(404).json({ error: 'residence_not_found' });
          return;
        }
        if (building.created_by !== userId) {
          response.status(403).json({ error: 'residence_not_owned' });
          return;
        }
        if (building.status !== 'completed') {
          response.status(409).json({ error: 'building_not_completed' });
          return;
        }
        response.json({
          quotes: await getStockCapacityUpgradeQuotes(client, building, userId),
        });
      } finally {
        client.release();
      }
    })().catch((error: unknown) => {
      console.error('Não foi possível calcular os upgrades de estoque:', error);
      response.status(503).json({ error: 'stock_upgrade_unavailable' });
    });
  });
  app.patch('/api/residential-buildings/:id/stock-upgrades', requireAuth, (request, response) => {
    const userId = authenticatedUserIds.get(request);
    const body = request.body as Record<string, unknown> | null;
    const stockKey = body?.stockKey;
    const direction = body?.direction;
    if (
      !residenceIdPattern.test(request.params.id) ||
      typeof stockKey !== 'string' ||
      (direction !== 'upgrade' && direction !== 'downgrade')
    ) {
      response.status(400).json({ error: 'invalid_stock_upgrade' });
      return;
    }
    if (!userId) {
      response.status(401).json({ error: 'unauthorized' });
      return;
    }
    void (async () => {
      const client = await pool.connect();
      let walletBalance: number | null = null;
      let investmentAmount = 0;
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
        const { rows } = await client.query<ResidentialBuildingRow & { created_by: string }>(
          `SELECT ${ALL_BUILDING_COLUMNS}, created_by
           FROM all_buildings WHERE id = $1 FOR UPDATE`,
          [request.params.id],
        );
        const building = rows[0];
        if (!building) {
          await client.query('ROLLBACK');
          response.status(404).json({ error: 'residence_not_found' });
          return;
        }
        if (building.created_by !== userId) {
          await client.query('ROLLBACK');
          response.status(403).json({ error: 'residence_not_owned' });
          return;
        }
        if (building.status !== 'completed') {
          await client.query('ROLLBACK');
          response.status(409).json({ error: 'building_not_completed' });
          return;
        }
        const definition = getResidenceDefinition(building.building_type);
        const slot = definition &&
          getStockCapacitySlots(
            definition,
            building.selected_input_product_id,
            building.selected_stock_product_id,
          )
            .find((candidate) => candidate.key === stockKey);
        if (!definition || !slot) {
          await client.query('ROLLBACK');
          response.status(400).json({ error: 'invalid_stock_upgrade' });
          return;
        }
        const currentLevel = getStockLevel(building.stock_levels, slot.key);
        const targetLevel = currentLevel + (direction === 'upgrade' ? 1 : -1);
        if (targetLevel < 1 || targetLevel > 4) {
          await client.query('ROLLBACK');
          response.status(409).json({ error: 'stock_upgrade_level_limit' });
          return;
        }
        const targetCapacity = getStockCapacity(
          definition,
          slot.key,
          { ...building.stock_levels, [slot.key]: targetLevel },
          building.selected_stock_product_id,
        );
        if (
          direction === 'downgrade' &&
          getStockQuantityForKey(building, slot.key) > targetCapacity
        ) {
          await client.query('ROLLBACK');
          response.status(409).json({ error: 'stock_downgrade_requires_emptying' });
          return;
        }
        const quotes = await getStockCapacityUpgradeQuotes(client, building, userId);
        const quote = quotes.find((item) => item.key === slot.key);
        if (direction === 'upgrade') {
          if (!quote || quote.upgradeCost === null) {
            await client.query('ROLLBACK');
            response.status(409).json({ error: 'stock_upgrade_price_unavailable' });
            return;
          }
          const { rows: walletRows } = await client.query<{ balance: number }>(
            `UPDATE player_wallets
             SET balance = balance - $2::numeric
             WHERE user_id = $1 AND balance >= $2::numeric
             RETURNING balance::float8`,
            [userId, quote.upgradeCost],
          );
          if (!walletRows[0]) {
            await client.query('ROLLBACK');
            response.status(409).json({ error: 'insufficient_funds' });
            return;
          }
          walletBalance = walletRows[0].balance;
          investmentAmount = quote.upgradeCost;
        } else {
          investmentAmount = -(quote?.downgradeValue ?? 0);
        }
        const { rows: updated } = await client.query<ResidentialBuildingRow>(
          `UPDATE all_buildings
           SET stock_levels = jsonb_set(
             COALESCE(stock_levels, '{}'::jsonb),
             ARRAY[$2::text],
             to_jsonb($3::integer),
             true
           )
           WHERE id = $1
           RETURNING ${ALL_BUILDING_COLUMNS}`,
          [building.id, slot.key, targetLevel],
        );
        if (!updated[0]) throw new Error(`O estoque da construção ${building.id} não foi atualizado.`);
        await recordPlayerInvestment(client, userId, investmentAmount, 'stock_upgrade');
        await client.query('COMMIT');
        response.json({
          building: mapResidentialBuilding(updated[0]),
          walletBalance,
        });
        void publishCities().catch((error: unknown) => {
          console.error('O estoque foi atualizado, mas a atualização do mundo falhou:', error);
        });
      } catch (error) {
        await client.query('ROLLBACK').catch((rollbackError: unknown) => {
          console.error('Não foi possível reverter o upgrade de estoque:', rollbackError);
        });
        throw error;
      } finally {
        client.release();
      }
    })().catch((error: unknown) => {
      console.error('Não foi possível atualizar o nível do estoque:', error);
      response.status(503).json({ error: 'stock_upgrade_unavailable' });
    });
  });

  app.post(
    '/api/residential-buildings/:id/simulate-hiring',
    requireAuth,
    (request, response) => {
      const userId = authenticatedUserIds.get(request);
      const settings = parseWorkSettings(request.body);
      if (!residenceIdPattern.test(request.params.id) || !settings) {
        response.status(400).json({ error: 'invalid_work_settings' });
        return;
      }
      if (!userId) {
        response.status(401).json({ error: 'unauthorized' });
        return;
      }

      void (async () => {
        const client = await pool.connect();
        try {
          await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
          const { rows: selectedRows } = await client.query<{
            city_id: string;
            created_by: string;
            city_minimum_wage: number;
            city_average_wellbeing: number;
            average_worker_technique: number | null;
            building_type: ResidenceType;
            status: ResidentialBuilding['status'];
            active: boolean;
          }>(
            `SELECT building.city_id, building.created_by, city.minimum_wage AS city_minimum_wage,
                    COALESCE((SELECT SUM(home.occupants * home.wellbeing) /
                                      NULLIF(SUM(home.occupants), 0)
                              FROM all_buildings home
                              WHERE home.city_id = building.city_id
                                AND home.status = 'completed'
                                AND home.building_type = ANY(ARRAY[${CITY_RESIDENCE_TYPES.map((type) => `'${type}'`).join(', ')}]::text[])),
                             0)::float8 AS city_average_wellbeing,
                    ${AVERAGE_WORKER_TECHNIQUE_SQL('building.id')} AS average_worker_technique,
                    building.building_type, building.status, building.active
             FROM all_buildings AS building
             JOIN city_assemblies AS city ON city.id = building.city_id
             WHERE building.id = $1`,
            [request.params.id],
          );
          const selected = selectedRows[0];
          if (!selected) {
            await client.query('ROLLBACK');
            response.status(404).json({ error: 'residence_not_found' });
            return;
          }
          if (selected.created_by !== userId) {
            await client.query('ROLLBACK');
            response.status(403).json({ error: 'residence_not_owned' });
            return;
          }
          const definition = getResidenceDefinition(selected.building_type);
          const targetTechnique = selected.average_worker_technique ??
            getWorkerTechnique(selected.city_average_wellbeing);
          const targetWage = settings.wageByTechnique
            ? getTechniqueAdjustedWage(
                settings.wagePerTechniqueRate,
                targetTechnique,
                selected.city_minimum_wage,
              )
            : settings.wage;
          const targetWorkers = settings.desiredWorkersByWorkPoints && definition
            ? getWorkersForWorkPoints(
                settings.desiredWorkPointsPerDay,
                settings.workHoursPerDay,
                targetTechnique,
                getMaxDesiredWorkers(selected.building_type, selected.status),
              )
            : settings.desiredWorkers;
          if (
            !definition ||
            !selected.active ||
            (!settings.wageByTechnique && targetWage < selected.city_minimum_wage) ||
            (definition.kind === 'residence' && selected.status !== 'under_construction') ||
            settings.desiredWorkers > getMaxDesiredWorkers(selected.building_type, selected.status)
          ) {
            await client.query('ROLLBACK');
            response.status(400).json({ error: 'invalid_work_settings' });
            return;
          }

          const { rows } = await client.query<ResidentialBuildingRow & { created_by: string }>(
            `SELECT ${ALL_BUILDING_COLUMNS}, created_by
             FROM all_buildings
             WHERE city_id = $1`,
            [selected.city_id],
          );
          const activeResidentsByResidence = await getActiveResidentCounts(
            client,
            selected.city_id,
          );
          const { rows: qualificationRows } = await client.query<{
            residence_id: string;
            average_qualification: number;
          }>(
            `SELECT population.residence_id,
                    (SUM(population.people * population.average_qualification) /
                      NULLIF(SUM(population.people), 0))::float8 AS average_qualification
             FROM resident_population_groups population
             JOIN all_buildings home ON home.id = population.residence_id
             WHERE population.status = 'active' AND home.city_id = $1
             GROUP BY population.residence_id`,
            [selected.city_id],
          );
          const qualificationByResidence = new Map(
            qualificationRows.map((row) => [row.residence_id, row.average_qualification]),
          );
          const { rows: extraordinaryWorkers } = await client.query<{
            id: string;
            residence_id: string;
            qualification: number;
          }>(
            `SELECT person.id, person.residence_id,
                    person.qualification::float8 AS qualification
             FROM extraordinary_residents person
             JOIN all_buildings home ON home.id = person.residence_id
             WHERE person.status = 'active' AND home.city_id = $1
             ORDER BY person.residence_id, person.qualification DESC, person.id`,
            [selected.city_id],
          );
          const ownerPatrimonies = await getPlayerTotalPatrimonies(
            client,
            rows.map((row) => row.created_by),
          );
          await client.query('COMMIT');

          const selectedBuilding = rows.find((row) => row.id === request.params.id);
          if (!selectedBuilding) {
            throw new Error(`Não foi possível carregar a construção ${request.params.id}.`);
          }
          const buildings = rows.map((row) => {
            const building = {
              ...mapResidentialBuilding(row),
              ownerId: row.created_by,
            };
            return building.id === request.params.id
              ? {
                  ...building,
                  wage: targetWage,
                  wageByTechnique: settings.wageByTechnique,
                  wagePerTechniqueRate: settings.wagePerTechniqueRate,
                  workHoursPerDay: settings.workHoursPerDay,
                  desiredWorkers: targetWorkers,
                  fixedDesiredWorkers: settings.desiredWorkers,
                  desiredWorkersByWorkPoints: settings.desiredWorkersByWorkPoints,
                  desiredWorkPointsPerDay: settings.desiredWorkPointsPerDay,
                  minimumWorkerTechnique: settings.minimumWorkerTechnique,
                }
              : building;
          });
          const completedResidences = buildings.filter(
            (building) =>
              building.active &&
              building.status === 'completed' &&
              getResidenceDefinition(building.type)?.kind === 'residence',
          );
          const fixedResidentWorkplaceIds = getFixedResidentWorkplaceIds(completedResidences);
          const employmentOffers: ResidenceEmploymentOffer[] = buildings.flatMap((building) => {
            if (!building.active) return [];
            if (
              getResidenceDefinition(building.type)?.kind === 'residence' &&
              building.status !== 'under_construction'
            ) {
              return [];
            }
            const desiredWorkers = Math.min(
              building.desiredWorkers,
              getMaxDesiredWorkers(building.type, building.status),
            );
            const vacancies = Math.max(0, desiredWorkers - building.employed);
            return vacancies > 0
              ? [{
                  cityId: building.cityId,
                  type: building.type,
                  x: building.x,
                  y: building.y,
                  wage: building.wage,
                  vacancies,
                }]
              : [];
          });
          const residenceAppeals = calculateResidenceAppealsFromIncome(
            completedResidences.map((building) => {
              const residenceDefinition = RESIDENCES[building.type];
              return {
                id: building.id,
                cityId: building.cityId,
                type: building.type,
                x: building.x + residenceDefinition.width / 2,
                y: building.y + residenceDefinition.height / 2,
                salaryAverage: building.averageIncome,
                employed: building.employed,
                occupants: building.occupants,
                capacity: residenceDefinition.capacity,
                ownerPatrimony: getPlayerTotalPatrimony(ownerPatrimonies, building.ownerId),
                constructionAppeal: residenceDefinition.localAppeal,
              };
            }),
            employmentOffers,
          );
          const residences = completedResidences
            .filter((building) => building.occupants > 0)
            .map((building) => {
              const appeal = residenceAppeals.get(building.id);
              if (!appeal) {
                throw new Error(
                  `Não foi possível calcular o apreço interno da residência ${building.id}.`,
                );
              }
              return {
                id: building.id,
                ownerId: building.ownerId,
                cityId: building.cityId,
                type: building.type,
                x: building.x,
                y: building.y,
                occupants: building.occupants,
                availableWorkers: fixedResidentWorkplaceIds.has(building.id)
                  ? 0
                  : activeResidentsByResidence.get(building.id) ?? 0,
                ownerPatrimony: getPlayerTotalPatrimony(ownerPatrimonies, building.ownerId),
                wellbeing: building.wellbeing,
                internalAppeal: appeal.internalAppeal,
                technique: getWorkerTechnique(building.wellbeing),
                qualification: qualificationByResidence.get(building.id) ?? 0,
              };
            });
          const workplaces = buildings
            .filter(
              (building) =>
                building.active &&
                building.desiredWorkers > 0 &&
                (getResidenceDefinition(building.type)?.kind !== 'residence' ||
                  building.status === 'under_construction'),
            )
            .map((building) => ({
              ...building,
              ...(isSchoolType(building.type)
                ? {
                    minimumWorkerQualification:
                      building.schoolMinimumTeacherQualification ?? 0,
                  }
                : {}),
            }));
          const residencesById = new Map(residences.map((residence) => [residence.id, residence]));
          const extraordinaryEmploymentResidences = extraordinaryWorkers.flatMap((worker) => {
            const home = residencesById.get(worker.residence_id);
            return home && !fixedResidentWorkplaceIds.has(home.id)
              ? [{
                  ...home,
                  id: `${home.id}:${worker.id}`,
                  assignmentResidenceId: home.id,
                  workerId: worker.id,
                  occupants: 1,
                  availableWorkers: 1,
                  qualification: worker.qualification,
                }]
              : [];
          });
          const { individualAssignments, aggregateAssignments } =
            allocateWorkersWithIndividualCandidates(
              residences,
              workplaces,
              extraordinaryEmploymentResidences,
            );
          const hired = [...individualAssignments, ...aggregateAssignments]
            .filter((assignment) => assignment.workplaceId === request.params.id)
            .reduce((total, assignment) => total + assignment.count, 0);
          response.json({ hired });
        } finally {
          client.release();
        }
      })().catch((error: unknown) => {
        console.error('Não foi possível simular a contratação:', error);
        response.status(503).json({ error: 'hiring_simulation_unavailable' });
      });
    },
  );

  app.patch('/api/residential-buildings/:id/active', requireAuth, (request, response) => {
    const userId = authenticatedUserIds.get(request);
    const active = request.body?.active;
    if (!residenceIdPattern.test(request.params.id) || typeof active !== 'boolean') {
      response.status(400).json({ error: 'invalid_active_state' });
      return;
    }
    if (!userId) {
      response.status(401).json({ error: 'unauthorized' });
      return;
    }

    void (async () => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
        const { rows } = await client.query<
          ResidentialBuildingRow & { created_by: string }
        >(
          `UPDATE all_buildings
           SET active = $3,
              desired_workers = CASE WHEN $3 THEN fixed_desired_workers ELSE 0 END
           WHERE id = $1 AND created_by = $2
           RETURNING ${ALL_BUILDING_COLUMNS}, created_by`,
          [request.params.id, userId, active],
        );
        if (!rows[0]) {
          await client.query('ROLLBACK');
          const { rows: existing } = await client.query<{ id: string }>(
            'SELECT id FROM all_buildings WHERE id = $1',
            [request.params.id],
          );
          response.status(existing[0] ? 403 : 404).json(
            existing[0] ? { error: 'residence_not_owned' } : { error: 'residence_not_found' },
          );
          return;
        }
        if (!active) {
          await client.query(
            'DELETE FROM job_assignments WHERE workplace_id = $1',
            [request.params.id],
          );
        }
        await client.query('COMMIT');
        response.json(mapResidentialBuilding(rows[0]));
        void publishCities().catch((error: unknown) => {
          console.error('O estado ativo da construção foi atualizado, mas a publicação falhou:', error);
        });
      } catch (error: unknown) {
        await client.query('ROLLBACK').catch(() => undefined);
        console.error('Não foi possível atualizar o estado ativo da construção:', error);
        response.status(503).json({ error: 'active_state_update_unavailable' });
      } finally {
        client.release();
      }
    })();
  });

  app.patch('/api/residential-buildings/:id/work-settings', requireAuth, (request, response) => {
    const userId = authenticatedUserIds.get(request);
    const settings = parseWorkSettings(request.body);
    if (!residenceIdPattern.test(request.params.id) || !settings) {
      response.status(400).json({ error: 'invalid_work_settings' });
      return;
    }
    if (!userId) {
      response.status(401).json({ error: 'unauthorized' });
      return;
    }

    void (async () => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
        const { rows: buildingRows } = await client.query<
          ResidentialBuildingRow & { created_by: string; city_average_wellbeing: number }
        >(
          `SELECT ${ALL_BUILDING_COLUMNS}, created_by,
                  ${CITY_AVERAGE_WELLBEING_SQL('all_buildings.city_id')} AS city_average_wellbeing
           FROM all_buildings WHERE id = $1 FOR UPDATE`,
          [request.params.id],
        );
        const building = buildingRows[0];
        if (!building) {
          await client.query('ROLLBACK');
          response.status(404).json({ error: 'residence_not_found' });
          return;
        }
        if (building.created_by !== userId) {
          await client.query('ROLLBACK');
          response.status(403).json({ error: 'residence_not_owned' });
          return;
        }
        const definition = getResidenceDefinition(building.building_type);
        const isSchool = isSchoolType(building.building_type);
        const maxWorkPointsMode = getMaxWorkPointsMode(building.building_type);
        if (
          settings.maxWorkPointsEnabled &&
          (maxWorkPointsMode === null || building.status !== 'completed')
        ) {
          await client.query('ROLLBACK');
          response.status(400).json({ error: 'invalid_work_settings' });
          return;
        }
        const workHoursPerDay = isSchool ? 8 : settings.workHoursPerDay;
        const wageByTechnique = isSchool ? false : settings.wageByTechnique;
        const desiredWorkersByWorkPoints = isSchool
          ? false
          : settings.maxWorkPointsEnabled
            ? building.desired_workers_by_work_points
            : settings.desiredWorkersByWorkPoints;
        const desiredWorkPointsPerDay = isSchool
          ? 0
          : settings.maxWorkPointsEnabled
            ? building.desired_work_points_per_day
            : settings.desiredWorkPointsPerDay;
        const minimumWorkerTechnique = isSchool
          ? DEFAULT_MIN_WORKER_TECHNIQUE
          : settings.minimumWorkerTechnique;
        if (
          !definition ||
          (definition.kind === 'residence' && building.status !== 'under_construction') ||
          settings.desiredWorkers > getMaxDesiredWorkers(building.building_type, building.status)
        ) {
          await client.query('ROLLBACK');
          response.status(400).json({ error: 'invalid_work_settings' });
          return;
        }
        if (
          isSchool &&
          building.school_cycle_active &&
          settings.desiredWorkers !== building.fixed_desired_workers
        ) {
          await client.query('ROLLBACK');
          response.status(409).json({ error: 'school_cycle_active' });
          return;
        }
        const technique = building.average_worker_technique ??
          getWorkerTechnique(building.city_average_wellbeing);
        const wage = wageByTechnique
          ? getTechniqueAdjustedWage(
              settings.wagePerTechniqueRate,
              technique,
              building.city_minimum_wage,
            )
          : settings.wage;
        if (!wageByTechnique && wage < building.city_minimum_wage) {
          await client.query('ROLLBACK');
          response.status(400).json({ error: 'wage_below_minimum' });
          return;
        }
        const maximumWorkers = getMaxDesiredWorkers(building.building_type, building.status);
        const warehouseActivity = settings.maxWorkPointsEnabled && maxWorkPointsMode === 'warehouse'
          ? (await client.query<{
              demand: number;
              month_average: number;
              work_points: number;
            }>(
              `WITH current_day AS (
                 SELECT (world_time AT TIME ZONE 'UTC')::date AS day
                 FROM world_state WHERE id = 1
               )
               SELECT COALESCE(latest.demand, 0)::float8 AS demand,
                      COALESCE(monthly.month_average, 0)::float8 AS month_average,
                      COALESCE(production.work_points, 0)::float8 AS work_points
               FROM current_day
               LEFT JOIN LATERAL (
                 SELECT demand.day, demand.demand
                 FROM warehouse_demand demand
                 WHERE demand.building_id = $1
                   AND demand.day > current_day.day - 30
                 ORDER BY demand.day DESC
                 LIMIT 1
               ) latest ON true
               LEFT JOIN production_history production
                 ON production.building_id = $1
                AND production.day = latest.day
               LEFT JOIN LATERAL (
                 SELECT SUM(demand.demand) / 30.0 AS month_average
                 FROM warehouse_demand demand
                 WHERE demand.building_id = $1
                   AND demand.day > current_day.day - 30
               ) monthly ON true`,
              [request.params.id],
            )).rows[0] ?? { demand: 0, month_average: 0, work_points: 0 }
          : { demand: 0, month_average: 0, work_points: 0 };
        const maxWorkPointsTarget = settings.maxWorkPointsEnabled
          ? getMaxWorkPointsTarget(
              building,
              warehouseActivity.demand,
              warehouseActivity.month_average,
              warehouseActivity.work_points,
            )
          : building.max_work_points_target;
        const configuredWorkers = desiredWorkersByWorkPoints
          ? getWorkersForWorkPoints(
              desiredWorkPointsPerDay,
              workHoursPerDay,
              technique,
              maximumWorkers,
            )
          : settings.desiredWorkers;
        const currentFarmSettings = {
          enabled: building.farm_auto_planting_enabled,
          plantingMonths: building.farm_auto_planting_months,
          plantingWorkers: building.farm_planting_workers,
          plantingWorkersByWorkPoints: building.farm_planting_workers_by_work_points,
          plantingWorkPointsPerDay: building.farm_planting_work_points_per_day,
          harvestWorkers: building.farm_harvest_workers,
          harvestWorkersByWorkPoints: building.farm_harvest_workers_by_work_points,
          harvestWorkPointsPerDay: building.farm_harvest_work_points_per_day,
          harvestWorkersByEndDate: building.farm_harvest_workers_by_end_date,
          harvestDeadlineMonths: building.farm_harvest_deadline_months,
        };
        let farmPhaseWorkers = 0;
        if (!settings.maxWorkPointsEnabled && building.farm_auto_planting_enabled) {
          if (building.crop_phase === 'growing') {
            farmPhaseWorkers = currentFarmSettings.plantingWorkersByWorkPoints
              ? getWorkersForWorkPoints(
                  currentFarmSettings.plantingWorkPointsPerDay,
                  workHoursPerDay,
                  technique,
                  maximumWorkers,
                )
              : currentFarmSettings.plantingWorkers;
          } else if (building.crop_phase === 'harvesting') {
            if (currentFarmSettings.harvestWorkersByEndDate) {
              const { rows: worldRows } = await client.query<{ current_day: string }>(
                `SELECT to_char(world_time AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS current_day
                 FROM world_state WHERE id = 1`,
              );
              const currentDay = worldRows[0]?.current_day;
              if (!currentDay) {
                throw new Error('O relógio global não está inicializado.');
              }
              farmPhaseWorkers = getWorkersForWorkPoints(
                getFarmHarvestWorkPointsTarget(
                  building.building_type,
                  building.crop_yield,
                  building.crop_harvested,
                  currentDay,
                  currentFarmSettings.harvestDeadlineMonths,
                ),
                workHoursPerDay,
                technique,
                maximumWorkers,
              );
            } else {
              farmPhaseWorkers = currentFarmSettings.harvestWorkersByWorkPoints
                ? getWorkersForWorkPoints(
                    currentFarmSettings.harvestWorkPointsPerDay,
                    workHoursPerDay,
                    technique,
                    maximumWorkers,
                  )
                : currentFarmSettings.harvestWorkers;
            }
          }
        }
        const targetWorkers = settings.maxWorkPointsEnabled
          ? getWorkersForWorkPoints(
              maxWorkPointsTarget,
              workHoursPerDay,
              technique,
              maximumWorkers,
            )
          : building.farm_auto_planting_enabled
            ? farmPhaseWorkers
            : configuredWorkers;
        const { rows } = await client.query<ResidentialBuildingRow>(
          `UPDATE all_buildings
             SET wage = $3, work_hours_per_day = $4, desired_workers = $5,
                 fixed_desired_workers = $6, desired_workers_by_work_points = $7,
                 desired_work_points_per_day = $8, wage_by_technique = $9,
                 wage_per_technique_rate = $10, minimum_worker_technique = $11,
                 max_work_points_enabled = $12, max_work_points_target = $13
             WHERE id = $1 AND created_by = $2
               AND (status = 'under_construction' OR building_type <> ALL($14::text[]))
           RETURNING ${ALL_BUILDING_COLUMNS}`,
          [
            request.params.id,
            userId,
            wage,
            workHoursPerDay,
            targetWorkers,
            settings.maxWorkPointsEnabled
              ? building.fixed_desired_workers
              : settings.desiredWorkers,
            desiredWorkersByWorkPoints,
            desiredWorkPointsPerDay,
            wageByTechnique,
            settings.wagePerTechniqueRate,
            minimumWorkerTechnique,
            settings.maxWorkPointsEnabled,
            maxWorkPointsTarget,
            RESIDENCE_BUILDING_TYPES,
          ],
        );
        if (!rows[0]) {
          await client.query('ROLLBACK');
          throw new Error(`A construção ${request.params.id} mudou durante a atualização.`);
        }

        await limitJobAssignments(client, request.params.id, targetWorkers);
        if (building.status === 'under_construction') {
          await assignIntermittentConstructionWorkers(client, request.params.id);
        }
        const { rows: updated } = await client.query<ResidentialBuildingRow>(
          `SELECT ${ALL_BUILDING_COLUMNS} FROM all_buildings WHERE id = $1`,
          [request.params.id],
        );
        await client.query('COMMIT');

        response.json(mapResidentialBuilding(updated[0]));
        void publishCities().catch((error: unknown) => {
          console.error('A construção foi atualizada, mas a atualização do mundo falhou:', error);
        });
      } catch (error: unknown) {
        await client.query('ROLLBACK').catch(() => undefined);
        console.error('Não foi possível atualizar a construção:', error);
        response.status(503).json({ error: 'residence_unavailable' });
      } finally {
        client.release();
      }
    })();
  });
  app.patch('/api/residential-buildings/:id/rent', requireAuth, (request, response) => {
    const userId = authenticatedUserIds.get(request);
    const rent = parseRent(request.body, null);
    if (!residenceIdPattern.test(request.params.id) || rent === null) {
      response.status(400).json({ error: 'invalid_rent' });
      return;
    }
    if (!userId) {
      response.status(401).json({ error: 'unauthorized' });
      return;
    }

    void (async () => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
        const { rows: stateRows } = await client.query<{ day: string }>(
          `SELECT to_char(world_time AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day
           FROM world_state WHERE id = 1 FOR UPDATE`,
        );
        const state = stateRows[0];
        if (!state) throw new Error('O relógio do mundo não está disponível para a realocação.');
        const { rows } = await client.query<
          ResidentialBuildingRow & { created_by: string }
        >(
          `SELECT ${ALL_BUILDING_COLUMNS}, created_by
           FROM all_buildings WHERE id = $1 FOR UPDATE`,
          [request.params.id],
        );
        const residence = rows[0];
        if (!residence) {
          await client.query('ROLLBACK');
          response.status(404).json({ error: 'residence_not_found' });
          return;
        }
        if (RESIDENCES[residence.building_type].chargesRent === false) {
          await client.query('ROLLBACK');
          response.status(409).json({ error: 'rent_not_supported' });
          return;
        }
        if (
          residence.created_by !== userId ||
          !RESIDENCE_BUILDING_TYPES.includes(residence.building_type)
        ) {
          await client.query('ROLLBACK');
          response.status(403).json({ error: 'residence_not_owned' });
          return;
        }

        let cityPopulation: number | null = null;
        if (residence.city_id) {
          const { rows: cityPopulationRows } = await client.query<{ population: number }>(
            `SELECT COALESCE(SUM(occupants), 0)::int AS population
             FROM all_buildings WHERE city_id = $1`,
            [residence.city_id],
          );
          cityPopulation = cityPopulationRows[0]?.population ?? 0;
        }
        const maximumRent = getMaxRentForCityPopulation(cityPopulation);
        if (rent > maximumRent) {
          await client.query('ROLLBACK');
          response.status(400).json({ error: 'rent_exceeds_city_limit', maximumRent });
          return;
        }

        const rentChanged = Number(residence.rent) !== rent;
        if (rentChanged && residence.city_id) {
          const { rows: averageRentRows } = await client.query<{
            city_average_rent: number | null;
          }>(
            `SELECT AVG(rent)::float8 AS city_average_rent
             FROM all_buildings
             WHERE city_id = $1
               AND status = 'completed'
               AND building_type = ANY($2::text[])`,
            [residence.city_id, RENT_CHARGING_RESIDENCE_TYPES],
          );
          const cityAverageRent = averageRentRows[0]?.city_average_rent;
          if (
            cityAverageRent !== null &&
            cityAverageRent !== undefined &&
            !isRentIncreaseWithinCityAverageStepLimit(
              Number(residence.rent),
              rent,
              cityAverageRent,
            )
          ) {
            await client.query('ROLLBACK');
            response.status(400).json({ error: 'rent_increase_step_limit' });
            return;
          }
        }
        if (rentChanged) {
          await client.query('UPDATE all_buildings SET rent = $2 WHERE id = $1', [
            residence.id,
            rent,
          ]);
          if (
            residence.status === 'completed' &&
            getResidenceDefinition(residence.building_type)?.kind === 'residence'
          ) {
            const relocationCounts = emptyPerformanceCounts();
            await measurePerformanceStage(
              'mudanças de residência',
              'mudança de aluguel',
              state.day,
              randomUUID(),
              relocationCounts,
              async () =>
                (await applyResidenceRelocations(
                  client,
                  state.day,
                  relocationCounts,
                  residence.id,
                )).length > 0,
              0,
              false,
              5,
            );
          }
        }

        const { rows: updatedRows } = await client.query<ResidentialBuildingRow>(
          `SELECT ${ALL_BUILDING_COLUMNS} FROM all_buildings WHERE id = $1`,
          [residence.id],
        );
        const updatedResidence = updatedRows[0];
        if (!updatedResidence) {
          throw new Error(
            `Não foi possível carregar a residência ${residence.id} após alterar o aluguel.`,
          );
        }
        await client.query('COMMIT');
        response.json(mapResidentialBuilding(updatedResidence));
        if (rentChanged) {
          void publishCities().catch((error: unknown) => {
            console.error('O aluguel foi atualizado, mas a atualização do mundo falhou:', error);
          });
        }
      } catch (error) {
        await client.query('ROLLBACK').catch((rollbackError: unknown) => {
          console.error('Não foi possível reverter a alteração de aluguel:', rollbackError);
        });
        throw error;
      } finally {
        client.release();
      }
    })().catch((error: unknown) => {
      console.error('Não foi possível atualizar o aluguel e realocar moradores:', error);
      if (!response.headersSent) {
        response.status(503).json({ error: 'residence_unavailable' });
      }
    });
  });
  app.post(
    '/api/residential-buildings/:id/simulate-school-enrollment',
    requireAuth,
    (request, response) => {
      const userId = authenticatedUserIds.get(request);
      const settings = parseSchoolEnrollmentSimulationSettings(request.body);
      if (!residenceIdPattern.test(request.params.id) || !settings) {
        response.status(400).json({ error: 'invalid_school_simulation_settings' });
        return;
      }
      if (!userId) {
        response.status(401).json({ error: 'unauthorized' });
        return;
      }

      void (async () => {
        const client = await pool.connect();
        try {
          await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
          const { rows: selectedRows } = await client.query<{
            city_id: string;
            created_by: string;
            building_type: ResidenceType;
            status: ResidentialBuilding['status'];
          }>(
            `SELECT city_id, created_by, building_type, status
             FROM all_buildings
             WHERE id = $1`,
            [request.params.id],
          );
          const selected = selectedRows[0];
          if (!selected) {
            await client.query('ROLLBACK');
            response.status(404).json({ error: 'school_not_found' });
            return;
          }
          if (!isSchoolType(selected.building_type)) {
            await client.query('ROLLBACK');
            response.status(400).json({ error: 'not_a_school' });
            return;
          }
          if (selected.status !== 'completed') {
            await client.query('ROLLBACK');
            response.status(409).json({ error: 'school_not_completed' });
            return;
          }
          if (selected.created_by !== userId) {
            await client.query('ROLLBACK');
            response.status(403).json({ error: 'school_not_owned' });
            return;
          }

          const { rows } = await client.query<ResidentialBuildingRow & { created_by: string }>(
            `SELECT ${ALL_BUILDING_COLUMNS}, created_by
             FROM all_buildings
             WHERE city_id = $1 AND status = 'completed'`,
            [selected.city_id],
          );
          const schools = rows.flatMap((building) =>
            isSchoolType(building.building_type)
              ? [{
                  id: building.id,
                  cityId: building.city_id,
                  ownerId: building.created_by,
                  type: building.building_type,
                  x: building.tile_x,
                  y: building.tile_y,
                  price: building.id === request.params.id ? settings.price : building.price,
                  classSize:
                    building.id === request.params.id
                      ? settings.classSize
                      : building.school_class_size,
                  minimumStudentQualification:
                    building.id === request.params.id
                      ? settings.minimumStudentQualification
                      : building.school_min_student_qa,
                  cycleActive:
                    building.id === request.params.id || building.school_cycle_active,
                  classCount: building.desired_workers,
                }]
              : [],
          );
          const residences = rows.flatMap((building) => {
            const definition = getResidenceDefinition(building.building_type);
            return definition?.kind === 'residence'
              ? [{
                  id: building.id,
                  cityId: building.city_id,
                  ownerId: building.created_by,
                  type: building.building_type,
                  x: building.tile_x,
                  y: building.tile_y,
                  averageIncome: building.average_income,
                }]
              : [];
          });
          const shopRows = rows.filter((building) => {
            const definition = getResidenceDefinition(building.building_type);
            return definition?.kind === 'shop' && Boolean(definition.stockProductId);
          });
          const shops = shopRows.flatMap((building) => {
            const productId = getResidenceDefinition(building.building_type)?.stockProductId;
            return productId
              ? [{
                  cityId: building.city_id,
                  productId,
                  price: building.price,
                }]
              : [];
          });
          const shopTypes = [...new Set(shopRows.map((building) => building.building_type))];
          const { rows: worldRows } = await client.query<{ day: string }>(
            `SELECT to_char(world_time AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day
             FROM world_state
             WHERE id = 1`,
          );
          const world = worldRows[0];
          if (!world) {
            throw new Error('O relógio do mundo não está disponível para a simulação escolar.');
          }
          const { rows: salesRows } = shopTypes.length > 0
            ? await client.query<{
                building_type: ResidenceType;
                units_sold: number;
                sale_price: number;
              }>(
                `SELECT shop.building_type, history.units_sold, history.sale_price
                 FROM commerce_history history
                 JOIN all_buildings shop ON shop.id = history.building_id
                 WHERE shop.city_id = $1
                   AND history.day >= $2::date - $4::integer
                   AND history.day < $2::date
                   AND shop.status = 'completed'
                   AND shop.building_type = ANY($3::text[])`,
                [
                  selected.city_id,
                  world.day,
                  shopTypes,
                  GAME_RULES.consumption.averagePriceWindowDays,
                ],
              )
            : { rows: [] };
          const history: CityProductSale[] = salesRows.flatMap((sale) => {
            const productId = getResidenceDefinition(sale.building_type)?.stockProductId;
            return productId
              ? [{
                  cityId: selected.city_id,
                  productId,
                  unitsSold: sale.units_sold,
                  price: sale.sale_price,
                }]
              : [];
          });
          const averagePrices = getCityProductAveragePrices(shops, history);
          const simulation = await simulateSchoolEnrollment(client, {
            schoolId: request.params.id,
            schools,
            residences,
            demandByProduct: demandBasicByProduct,
            averagePrices,
            shops,
            history,
          });
          await client.query('COMMIT');
          response.json(simulation);
        } catch (error) {
          await client.query('ROLLBACK').catch((rollbackError: unknown) => {
            console.error('Não foi possível reverter a simulação escolar:', rollbackError);
          });
          throw error;
        } finally {
          client.release();
        }
      })().catch((error: unknown) => {
        console.error('Não foi possível simular o número de alunos da escola:', error);
        if (!response.headersSent) {
          response.status(503).json({ error: 'school_simulation_unavailable' });
        }
      });
    },
  );
  app.patch('/api/residential-buildings/:id/school-settings', requireAuth, (request, response) => {
    const userId = authenticatedUserIds.get(request);
    const settings = parseSchoolSettings(request.body);
    if (!residenceIdPattern.test(request.params.id) || !settings) {
      response.status(400).json({ error: 'invalid_school_settings' });
      return;
    }
    if (!userId) {
      response.status(401).json({ error: 'unauthorized' });
      return;
    }

    void (async () => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
        const { rows } = await client.query<ResidentialBuildingRow & { created_by: string }>(
          `SELECT ${ALL_BUILDING_COLUMNS}, created_by
           FROM all_buildings
           WHERE id = $1
           FOR UPDATE`,
          [request.params.id],
        );
        const building = rows[0];
        if (!building) {
          await client.query('ROLLBACK');
          response.status(404).json({ error: 'school_not_found' });
          return;
        }
        if (!isSchoolType(building.building_type)) {
          await client.query('ROLLBACK');
          response.status(400).json({ error: 'not_a_school' });
          return;
        }
        if (building.created_by !== userId) {
          await client.query('ROLLBACK');
          response.status(403).json({ error: 'school_not_owned' });
          return;
        }
        if (
          building.school_cycle_active &&
          settings.classSize !== building.school_class_size
        ) {
          await client.query('ROLLBACK');
          response.status(409).json({ error: 'school_cycle_active' });
          return;
        }
        const { rows: updatedRows } = await client.query<ResidentialBuildingRow>(
          `UPDATE all_buildings
           SET school_class_size = $2,
               school_min_student_qa = $3,
               school_min_teacher_qa = $4
           WHERE id = $1
           RETURNING ${ALL_BUILDING_COLUMNS}`,
          [
            request.params.id,
            settings.classSize,
            settings.minimumStudentQualification,
            settings.minimumTeacherQualification,
          ],
        );
        await client.query('COMMIT');
        response.json(mapResidentialBuilding(updatedRows[0]));
      } catch (error) {
        await client.query('ROLLBACK').catch((rollbackError: unknown) => {
          console.error('Não foi possível reverter as configurações da escola:', rollbackError);
        });
        throw error;
      } finally {
        client.release();
      }
    })().catch((error: unknown) => {
      console.error('Não foi possível atualizar as configurações da escola:', error);
      if (!response.headersSent) {
        response.status(503).json({ error: 'school_settings_unavailable' });
      }
    });
  });
  app.get('/api/residential-buildings/:id/school-summary', requireAuth, (request, response) => {
    if (!residenceIdPattern.test(request.params.id)) {
      response.status(400).json({ error: 'invalid_school' });
      return;
    }
    void (async () => {
      const { rows: buildingRows } = await pool.query<{ building_type: ResidenceType }>(
        'SELECT building_type FROM all_buildings WHERE id = $1',
        [request.params.id],
      );
      if (!buildingRows[0]) {
        response.status(404).json({ error: 'school_not_found' });
        return;
      }
      if (!isSchoolType(buildingRows[0].building_type)) {
        response.status(400).json({ error: 'not_a_school' });
        return;
      }
      const [progressResult, historyResult] = await Promise.all([
        pool.query<{
          students: number;
          average_progress_months: number;
        }>(
          `SELECT
             COALESCE((
               SELECT SUM(students)::int
               FROM school_student_progress
               WHERE school_id = $1
             ), 0) AS students,
             COALESCE((
               SELECT AVG(progress_months)::float8
               FROM school_cycle_class_progress
               WHERE school_id = $1
             ), 0) AS average_progress_months`,
          [request.params.id],
        ),
        pool.query<{
          day: string;
          teacher_count: number;
          fee_revenue: number;
        }>(
          `SELECT to_char(day, 'YYYY-MM-DD') AS day, teacher_count, fee_revenue
           FROM school_daily_history
           WHERE school_id = $1
           ORDER BY day DESC
           LIMIT 1`,
          [request.params.id],
        ),
      ]);
      const progress = progressResult.rows[0];
      const history = historyResult.rows[0];
      response.json({
        students: progress?.students ?? 0,
        teacherCount: history?.teacher_count ?? 0,
        dailyRevenue: Number(history?.fee_revenue ?? 0),
        averageProgressMonths: progress?.average_progress_months ?? 0,
        lastProcessedDay: history?.day ?? null,
      });
    })().catch((error: unknown) => {
      console.error('Não foi possível consultar a frequência escolar:', error);
      if (!response.headersSent) {
        response.status(503).json({ error: 'school_summary_unavailable' });
      }
    });
  });
  app.get('/api/residential-buildings/:id/school-classes', requireAuth, (request, response) => {
    if (!residenceIdPattern.test(request.params.id)) {
      response.status(400).json({ error: 'invalid_school' });
      return;
    }
    void (async () => {
      const { rows: buildingRows } = await pool.query<{
        building_type: ResidenceType;
        school_class_size: number;
        municipal_laws: unknown;
      }>(
        `SELECT school.building_type, school.school_class_size, city.municipal_laws
         FROM all_buildings school
         JOIN city_assemblies city ON city.id = school.city_id
         WHERE school.id = $1`,
        [request.params.id],
      );
      const building = buildingRows[0];
      if (!building) {
        response.status(404).json({ error: 'school_not_found' });
        return;
      }
      if (!isSchoolType(building.building_type)) {
        response.status(400).json({ error: 'not_a_school' });
        return;
      }
      const schoolType: SchoolType = building.building_type;
      const municipalLaws = parseMunicipalLaws(
        building.municipal_laws,
        demandBasicByProduct,
      );
      if (!municipalLaws) {
        throw new Error(`As leis municipais da escola ${request.params.id} são inválidas.`);
      }
      const subsidizedBooksBonus = schoolType === 'school_i' &&
          municipalLaws.subsidizedChildrenBooks
        ? MUNICIPAL_SUBSIDIZED_BOOKS_QA_PER_CYCLE
        : 0;
      const { rows } = await pool.query<{
        class_index: number;
        teacher_qualification: number | null;
        extraordinary_teacher_id: string | null;
        extraordinary_teacher_name: string | null;
        extraordinary_teacher_age: number | null;
        extraordinary_teacher_status: ResidentStatus | null;
        extraordinary_teacher_education_level: number | null;
        extraordinary_teacher_qualification: number | null;
        teacher_residence_type: ResidenceType | null;
        teacher_residence_number: number | null;
        teacher_workplace_type: ResidenceType | null;
        teacher_workplace_number: number | null;
        teacher_city_name: string | null;
        students: number;
        progress_months: number;
        elapsed_days: number;
        cycle_started_at: string;
        student_days: number;
        accumulated_person_qa: number;
        average_student_qualification: number;
      }>(
        `SELECT metric.class_index, metric.progress_months, metric.elapsed_days,
                to_char(metric.cycle_started_at, 'YYYY-MM-DD') AS cycle_started_at,
                metric.student_days::float8 AS student_days,
                metric.accumulated_person_qa::float8 AS accumulated_person_qa,
                teacher.qualification::float8 AS teacher_qualification,
                person.id AS extraordinary_teacher_id,
                person.name AS extraordinary_teacher_name,
                person.age AS extraordinary_teacher_age,
                person.status AS extraordinary_teacher_status,
                person.education_level AS extraordinary_teacher_education_level,
                person.qualification::float8 AS extraordinary_teacher_qualification,
                home.building_type AS teacher_residence_type,
                home.building_number AS teacher_residence_number,
                workplace.building_type AS teacher_workplace_type,
                workplace.building_number AS teacher_workplace_number,
                city.name AS teacher_city_name,
                COALESCE(SUM(progress.students), 0)::int AS students,
                COALESCE(
                  SUM(progress.students * progress.average_qualification) /
                    NULLIF(SUM(progress.students), 0),
                  0
                )::float8 AS average_student_qualification
         FROM school_cycle_class_progress metric
         LEFT JOIN school_cycle_teachers teacher
           ON teacher.school_id = metric.school_id
          AND teacher.class_index = metric.class_index
         LEFT JOIN extraordinary_residents person
          ON person.id = teacher.extraordinary_resident_id
         LEFT JOIN all_buildings home ON home.id = person.residence_id
         LEFT JOIN city_assemblies city ON city.id = home.city_id
         LEFT JOIN all_buildings workplace ON workplace.id = person.workplace_id
         LEFT JOIN school_student_progress progress
           ON progress.school_id = metric.school_id
          AND progress.class_index = metric.class_index
         WHERE metric.school_id = $1
         GROUP BY metric.class_index, metric.progress_months, metric.elapsed_days,
                 metric.cycle_started_at, metric.student_days, metric.accumulated_person_qa,
                 teacher.qualification, person.id, person.name,
                 person.age, person.status, person.education_level, person.qualification,
                 home.building_type, home.building_number, workplace.building_type,
                 workplace.building_number, city.name
         ORDER BY metric.class_index`,
        [request.params.id],
      );
      response.json({
        classes: rows.map((row) => {
          const cycleMonths = SCHOOL_RULES[schoolType].cycleYears * 12;
          const progress = summarizeSchoolClassProgress(
            row.elapsed_days,
            row.student_days,
            row.accumulated_person_qa,
          );
          return {
            classNumber: row.class_index + 1,
            teacherQualification: row.teacher_qualification,
            extraordinaryTeacher: row.extraordinary_teacher_id &&
              row.extraordinary_teacher_name !== null &&
              row.extraordinary_teacher_age !== null &&
              row.extraordinary_teacher_status !== null &&
              row.extraordinary_teacher_education_level !== null &&
              row.extraordinary_teacher_qualification !== null &&
              row.teacher_residence_type !== null &&
              row.teacher_residence_number !== null
              ? {
                  id: row.extraordinary_teacher_id,
                  name: row.extraordinary_teacher_name,
                  age: row.extraordinary_teacher_age,
                  status: row.extraordinary_teacher_status,
                  educationLevel: row.extraordinary_teacher_education_level as EducationLevel,
                  qualification: row.extraordinary_teacher_qualification,
                  residence: getResidentialBuildingName(
                    row.teacher_residence_type,
                    row.teacher_residence_number,
                  ),
                  workplace: row.teacher_workplace_type && row.teacher_workplace_number !== null
                    ? getResidentialBuildingName(
                        row.teacher_workplace_type,
                        row.teacher_workplace_number,
                      )
                    : null,
                  cityName: row.teacher_city_name ?? '',
                }
              : null,
            students: row.students,
            progressMonths: row.progress_months,
            cycleMonths,
            averageStudentQualification: row.average_student_qualification,
            qaAcquired: progress.qaAcquired,
            averageClassSize: progress.averageClassSize,
            expectedFinalQualification: row.teacher_qualification === null
              ? null
              : getProjectedFinalSchoolQualification(
                  schoolType,
                  row.teacher_qualification,
                  row.average_student_qualification,
                  building.school_class_size,
                  row.elapsed_days,
                  progress.qaAcquired,
                  row.cycle_started_at,
                  subsidizedBooksBonus,
                ),
          };
        }),
      });
    })().catch((error: unknown) => {
      console.error('Não foi possível consultar as turmas da escola:', error);
      if (!response.headersSent) {
        response.status(503).json({ error: 'school_classes_unavailable' });
      }
    });
  });
  app.patch('/api/residential-buildings/:id/school-cycle', requireAuth, (request, response) => {
    const userId = authenticatedUserIds.get(request);
    const action = parseSchoolCycleAction(request.body);
    if (!residenceIdPattern.test(request.params.id) || !action) {
      response.status(400).json({ error: 'invalid_school_cycle_action' });
      return;
    }
    if (!userId) {
      response.status(401).json({ error: 'unauthorized' });
      return;
    }

    void (async () => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
        const { rows } = await client.query<ResidentialBuildingRow & { created_by: string }>(
          `SELECT ${ALL_BUILDING_COLUMNS}, created_by
           FROM all_buildings WHERE id = $1 FOR UPDATE`,
          [request.params.id],
        );
        const building = rows[0];
        if (!building) {
          await client.query('ROLLBACK');
          response.status(404).json({ error: 'school_not_found' });
          return;
        }
        if (!isSchoolType(building.building_type)) {
          await client.query('ROLLBACK');
          response.status(400).json({ error: 'not_a_school' });
          return;
        }
        if (building.created_by !== userId) {
          await client.query('ROLLBACK');
          response.status(403).json({ error: 'school_not_owned' });
          return;
        }
        if (building.status !== 'completed') {
          await client.query('ROLLBACK');
          response.status(400).json({ error: 'school_not_completed' });
          return;
        }
        if (action === 'stop') {
          await client.query(
            'UPDATE all_buildings SET school_cycle_active = false WHERE id = $1',
            [building.id],
          );
          await client.query('DELETE FROM school_student_progress WHERE school_id = $1', [
            building.id,
          ]);
          await client.query('DELETE FROM school_cycle_teachers WHERE school_id = $1', [
            building.id,
          ]);
          await client.query(
            'DELETE FROM school_cycle_class_progress WHERE school_id = $1',
            [building.id],
          );
        } else if (!building.school_cycle_active) {
          await client.query(
            'DELETE FROM school_cycle_class_progress WHERE school_id = $1',
            [building.id],
          );
          const desiredTeachers = Math.min(
            building.fixed_desired_workers,
            getMaxDesiredWorkers(building.building_type, building.status),
          );
          const dailyWage = building.wage_by_technique
            ? getTechniqueAdjustedWage(
                building.wage_per_technique_rate,
                building.average_worker_technique ?? DEFAULT_MIN_WORKER_TECHNIQUE,
                building.city_minimum_wage,
              )
            : building.wage;
          await client.query(
            `UPDATE all_buildings
             SET school_cycle_active = true,
                 work_hours_per_day = 8,
                 desired_workers = $2,
                 fixed_desired_workers = $2,
                 desired_workers_by_work_points = false,
                 desired_work_points_per_day = 0,
                 wage = $3,
                 wage_by_technique = false,
                 minimum_worker_technique = $4
             WHERE id = $1`,
            [building.id, desiredTeachers, dailyWage, DEFAULT_MIN_WORKER_TECHNIQUE],
          );
          await limitJobAssignments(client, building.id, desiredTeachers);
        }
        const { rows: updatedRows } = await client.query<ResidentialBuildingRow>(
          `SELECT ${ALL_BUILDING_COLUMNS} FROM all_buildings WHERE id = $1`,
          [building.id],
        );
        await client.query('COMMIT');
        response.json(mapResidentialBuilding(updatedRows[0]));
        void publishCities().catch((error: unknown) => {
          console.error('O ciclo escolar mudou, mas a atualização do mundo falhou:', error);
        });
      } catch (error: unknown) {
        await client.query('ROLLBACK').catch((rollbackError: unknown) => {
          console.error('Não foi possível reverter a alteração do ciclo escolar:', rollbackError);
        });
        throw error;
      } finally {
        client.release();
      }
    })().catch((error: unknown) => {
      console.error('Não foi possível alterar o ciclo escolar:', error);
      if (!response.headersSent) {
        response.status(503).json({ error: 'school_cycle_unavailable' });
      }
    });
  });
  app.patch('/api/residential-buildings/:id/price', requireAuth, (request, response) => {
    const userId = authenticatedUserIds.get(request);
    const requestBody: unknown = request.body;
    const body = typeof requestBody === 'object' && requestBody !== null && !Array.isArray(requestBody)
      ? requestBody as Record<string, unknown>
      : null;
    const hasPrice = body !== null && 'price' in body;
    const hasDynamicPriceEnabled = body !== null && 'dynamicPriceEnabled' in body;
    const hasDynamicAvailabilityEnabled = body !== null && 'dynamicAvailabilityEnabled' in body;
    const price = hasPrice ? parsePrice({ price: body.price }) : null;
    const dynamicPriceEnabled = hasDynamicPriceEnabled ? body.dynamicPriceEnabled : undefined;
    const dynamicAvailabilityEnabled = hasDynamicAvailabilityEnabled
      ? body.dynamicAvailabilityEnabled
      : undefined;
    if (
      !residenceIdPattern.test(request.params.id) ||
      (!hasPrice && !hasDynamicPriceEnabled && !hasDynamicAvailabilityEnabled) ||
      (hasPrice && price === null) ||
      (hasDynamicPriceEnabled && typeof dynamicPriceEnabled !== 'boolean') ||
      (hasDynamicAvailabilityEnabled && typeof dynamicAvailabilityEnabled !== 'boolean')
    ) {
      response.status(400).json({ error: 'invalid_price' });
      return;
    }
    if (dynamicPriceEnabled === true && dynamicAvailabilityEnabled === true) {
      response.status(400).json({ error: 'invalid_dynamic_price_setting' });
      return;
    }
    if (!userId) {
      response.status(401).json({ error: 'unauthorized' });
      return;
    }

    void (async () => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
        const { rows } = await client.query<ResidentialBuildingRow & { created_by: string }>(
          `SELECT ${ALL_BUILDING_COLUMNS}, created_by
           FROM all_buildings WHERE id = $1 FOR UPDATE`,
          [request.params.id],
        );
        const building = rows[0];
        if (!building) {
          await client.query('ROLLBACK');
          response.status(404).json({ error: 'residence_not_found' });
          return;
        }
        if (building.created_by !== userId) {
          await client.query('ROLLBACK');
          response.status(403).json({ error: 'residence_not_owned' });
          return;
        }
        if (![...SHOP_TYPES, ...SCHOOL_TYPES].some((type) => type === building.building_type)) {
          await client.query('ROLLBACK');
          response.status(400).json({ error: 'invalid_price' });
          return;
        }
        if (
          (hasDynamicPriceEnabled || hasDynamicAvailabilityEnabled) &&
          !SHOP_TYPES.some((type) => type === building.building_type)
        ) {
          await client.query('ROLLBACK');
          response.status(400).json({ error: 'invalid_dynamic_price_setting' });
          return;
        }
        if (dynamicPriceEnabled === true) {
          const productId = getResidenceDefinition(building.building_type)?.stockProductId;
          if (!productId) {
            await client.query('ROLLBACK');
            response.status(400).json({ error: 'invalid_dynamic_price_setting' });
            return;
          }
          const { rows: costRows } = await client.query(
            `SELECT 1
             FROM player_product_costs
             WHERE user_id = $1 AND product_id = $2`,
            [userId, productId],
          );
          if (costRows.length === 0) {
            await client.query('ROLLBACK');
            response.status(409).json({ error: 'dynamic_price_unit_cost_unavailable' });
            return;
          }
        }
        const { rows: updatedRows } = await client.query<ResidentialBuildingRow>(
          `UPDATE all_buildings
           SET price = COALESCE($2::numeric, price),
               dynamic_price_enabled = CASE
                 WHEN $4::boolean IS TRUE THEN FALSE
                 ELSE COALESCE($3::boolean, dynamic_price_enabled)
               END,
               dynamic_availability_enabled = CASE
                 WHEN $3::boolean IS TRUE THEN FALSE
                 ELSE COALESCE($4::boolean, dynamic_availability_enabled)
               END
           WHERE id = $1
           RETURNING ${ALL_BUILDING_COLUMNS}`,
          [
            request.params.id,
            price,
            hasDynamicPriceEnabled ? dynamicPriceEnabled : null,
            hasDynamicAvailabilityEnabled ? dynamicAvailabilityEnabled : null,
          ],
        );
        await client.query('COMMIT');
        response.json(mapResidentialBuilding(updatedRows[0]));
        void publishCities().catch((error: unknown) => {
          console.error('O preço foi atualizado, mas a atualização do mundo falhou:', error);
        });
      } catch (error: unknown) {
        await client.query('ROLLBACK').catch((rollbackError: unknown) => {
          console.error('Não foi possível reverter a alteração de preço:', rollbackError);
        });
        throw error;
      } finally {
        client.release();
      }
    })().catch((error: unknown) => {
      console.error('Não foi possível atualizar o preço:', error);
      if (!response.headersSent) {
        response.status(503).json({ error: 'residence_unavailable' });
      }
    });
  });
  app.patch('/api/residential-buildings/:id/input-product', requireAuth, (request, response) => {
    const userId = authenticatedUserIds.get(request);
    if (!residenceIdPattern.test(request.params.id) || !userId) {
      response.status(!userId ? 401 : 400).json({ error: !userId ? 'unauthorized' : 'invalid_residence' });
      return;
    }

    void (async () => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
        const { rows: buildings } = await client.query<{
          building_type: ResidenceType;
          created_by: string;
          status: string;
        }>(
          `SELECT building_type, created_by, status
           FROM all_buildings
           WHERE id = $1 FOR UPDATE`,
          [request.params.id],
        );
        const existing = buildings[0];
        if (!existing) {
          await client.query('ROLLBACK');
          response.status(404).json({ error: 'residence_not_found' });
          return;
        }
        if (existing.created_by !== userId) {
          await client.query('ROLLBACK');
          response.status(403).json({ error: 'residence_not_owned' });
          return;
        }
        const productId = parseInputProductSelection(existing.building_type, request.body);
        if (!productId) {
          await client.query('ROLLBACK');
          response.status(400).json({ error: 'invalid_input_product' });
          return;
        }
        if (existing.status !== 'completed') {
          await client.query('ROLLBACK');
          response.status(409).json({ error: 'building_not_completed' });
          return;
        }
        await client.query(
          `DELETE FROM building_input_stock
           WHERE building_id = $1 AND product_id <> $2`,
          [request.params.id, productId],
        );
        await client.query(
          `UPDATE all_buildings
           SET selected_input_product_id = $2
           WHERE id = $1`,
          [request.params.id, productId],
        );
        const { rows } = await client.query<ResidentialBuildingRow>(
          `SELECT ${ALL_BUILDING_COLUMNS}
           FROM all_buildings
           WHERE id = $1`,
          [request.params.id],
        );
        await client.query('COMMIT');
        response.json(mapResidentialBuilding(rows[0]));
        void publishCities().catch((error: unknown) => {
          console.error('A matéria-prima foi atualizada, mas a publicação do mundo falhou:', error);
        });
      } catch (error) {
        await client.query('ROLLBACK').catch((rollbackError: unknown) => {
          console.error('Não foi possível reverter a troca de matéria-prima:', rollbackError);
        });
        console.error('Não foi possível trocar a matéria-prima da construção:', error);
        response.status(503).json({ error: 'input_product_update_unavailable' });
      } finally {
        client.release();
      }
    })().catch((error: unknown) => {
      console.error('Não foi possível iniciar a troca de matéria-prima:', error);
      response.status(503).json({ error: 'input_product_update_unavailable' });
    });
  });
  app.patch('/api/residential-buildings/:id/output-product', requireAuth, (request, response) => {
    const userId = authenticatedUserIds.get(request);
    if (!residenceIdPattern.test(request.params.id) || !userId) {
      response.status(!userId ? 401 : 400).json({ error: !userId ? 'unauthorized' : 'invalid_residence' });
      return;
    }

    void (async () => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
        const { rows: buildings } = await client.query<{
          building_type: ResidenceType;
          created_by: string;
          status: string;
        }>(
          `SELECT building_type, created_by, status
           FROM all_buildings
           WHERE id = $1 FOR UPDATE`,
          [request.params.id],
        );
        const existing = buildings[0];
        if (!existing) {
          await client.query('ROLLBACK');
          response.status(404).json({ error: 'residence_not_found' });
          return;
        }
        if (existing.created_by !== userId) {
          await client.query('ROLLBACK');
          response.status(403).json({ error: 'residence_not_owned' });
          return;
        }
        const productId = parseOutputProductSelection(existing.building_type, request.body);
        if (!productId) {
          await client.query('ROLLBACK');
          response.status(400).json({ error: 'invalid_output_product' });
          return;
        }
        if (existing.status !== 'completed') {
          await client.query('ROLLBACK');
          response.status(409).json({ error: 'building_not_completed' });
          return;
        }
        await client.query(
          `UPDATE all_buildings
           SET selected_stock_product_id = $2,
               stock = 0,
               production_progress = 0
           WHERE id = $1`,
          [request.params.id, productId],
        );
        const { rows } = await client.query<ResidentialBuildingRow>(
          `SELECT ${ALL_BUILDING_COLUMNS}
           FROM all_buildings
           WHERE id = $1`,
          [request.params.id],
        );
        await client.query('COMMIT');
        response.json(mapResidentialBuilding(rows[0]));
        void publishCities().catch((error: unknown) => {
          console.error('O produto foi atualizado, mas a publicação do mundo falhou:', error);
        });
      } catch (error) {
        await client.query('ROLLBACK').catch((rollbackError: unknown) => {
          console.error('Não foi possível reverter a troca de produto:', rollbackError);
        });
        console.error('Não foi possível trocar o produto da residência:', error);
        response.status(503).json({ error: 'output_product_update_unavailable' });
      } finally {
        client.release();
      }
    })().catch((error: unknown) => {
      console.error('Não foi possível iniciar a troca de produto da residência:', error);
      response.status(503).json({ error: 'output_product_update_unavailable' });
    });
  });
  app.put('/api/residential-buildings/:id/farm-automation', requireAuth, (request, response) => {
    const userId = authenticatedUserIds.get(request);
    const settings = parseFarmAutomationSettings(request.body, 100000);
    if (!residenceIdPattern.test(request.params.id) || !settings) {
      response.status(400).json({ error: 'invalid_farm_automation' });
      return;
    }
    if (!userId) {
      response.status(401).json({ error: 'unauthorized' });
      return;
    }

    void (async () => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
        const { rows: buildingRows } = await client.query<
          ResidentialBuildingRow & { created_by: string; city_average_wellbeing: number }
        >(
          `SELECT ${ALL_BUILDING_COLUMNS}, created_by,
                  ${CITY_AVERAGE_WELLBEING_SQL('all_buildings.city_id')} AS city_average_wellbeing
           FROM all_buildings WHERE id = $1 FOR UPDATE`,
          [request.params.id],
        );
        const building = buildingRows[0];
        if (!building) {
          await client.query('ROLLBACK');
          response.status(404).json({ error: 'residence_not_found' });
          return;
        }
        if (building.created_by !== userId) {
          await client.query('ROLLBACK');
          response.status(403).json({ error: 'residence_not_owned' });
          return;
        }
        const definition = getResidenceDefinition(building.building_type);
        if (
          !isAutomatableFarmType(building.building_type) ||
          building.status !== 'completed' ||
          !definition ||
          definition.kind !== 'farm' ||
          settings.plantingWorkers > definition.maxWorkers ||
          settings.harvestWorkers > definition.maxWorkers
        ) {
          await client.query('ROLLBACK');
          response.status(400).json({ error: 'invalid_farm_automation' });
          return;
        }
        const { rows: worldRows } = await client.query<{ current_day: string }>(
          `SELECT to_char(world_time AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS current_day
           FROM world_state WHERE id = 1`,
        );
        const currentDay = worldRows[0]?.current_day;
        if (!currentDay) {
          throw new Error('O relógio global não está inicializado.');
        }
        const { rows } = await client.query<ResidentialBuildingRow>(
          `UPDATE all_buildings
           SET farm_auto_planting_enabled = $3,
               farm_auto_planting_months = $4::smallint[],
               farm_planting_workers = $5,
               farm_planting_workers_by_work_points = $6,
               farm_planting_work_points_per_day = $7,
               farm_harvest_workers = $8,
               farm_harvest_workers_by_work_points = $9,
               farm_harvest_work_points_per_day = $10,
               farm_harvest_workers_by_end_date = $11,
               farm_harvest_deadline_months = $12::smallint[]
           WHERE id = $1 AND created_by = $2
           RETURNING ${ALL_BUILDING_COLUMNS}`,
          [
            request.params.id,
            userId,
            settings.enabled,
            settings.plantingMonths,
            settings.plantingWorkers,
            settings.plantingWorkersByWorkPoints,
            settings.plantingWorkPointsPerDay,
            settings.harvestWorkers,
            settings.harvestWorkersByWorkPoints,
            settings.harvestWorkPointsPerDay,
            settings.harvestWorkersByEndDate,
            settings.harvestDeadlineMonths,
          ],
        );
        const technique = building.average_worker_technique ??
          getWorkerTechnique(building.city_average_wellbeing);
        const targetWorkers = settings.enabled
          ? building.crop_phase === 'harvesting'
            ? settings.harvestWorkersByEndDate
              ? getWorkersForWorkPoints(
                  getFarmHarvestWorkPointsTarget(
                    building.building_type,
                    building.crop_yield,
                    building.crop_harvested,
                    currentDay,
                    settings.harvestDeadlineMonths,
                  ),
                  building.work_hours_per_day,
                  technique,
                  definition.maxWorkers,
                )
              : settings.harvestWorkersByWorkPoints
                ? getWorkersForWorkPoints(
                    settings.harvestWorkPointsPerDay,
                    building.work_hours_per_day,
                    technique,
                    definition.maxWorkers,
                  )
                : settings.harvestWorkers
            : building.crop_phase === 'growing'
              ? settings.plantingWorkersByWorkPoints
                ? getWorkersForWorkPoints(
                    settings.plantingWorkPointsPerDay,
                    building.work_hours_per_day,
                    technique,
                    definition.maxWorkers,
                  )
                : settings.plantingWorkers
              : 0
          : building.desired_workers_by_work_points
            ? getWorkersForWorkPoints(
                building.desired_work_points_per_day,
                building.work_hours_per_day,
                technique,
                definition.maxWorkers,
              )
            : building.fixed_desired_workers;
        await client.query('UPDATE all_buildings SET desired_workers = $2 WHERE id = $1', [
          request.params.id,
          targetWorkers,
        ]);
        await limitJobAssignments(client, request.params.id, targetWorkers);
        const { rows: updatedRows } = await client.query<ResidentialBuildingRow>(
          `SELECT ${ALL_BUILDING_COLUMNS} FROM all_buildings WHERE id = $1`,
          [request.params.id],
        );
        await client.query('COMMIT');

        response.json(mapResidentialBuilding(updatedRows[0]));
        void publishCities().catch((error: unknown) => {
          console.error('A automação foi atualizada, mas a atualização do mundo falhou:', error);
        });
      } catch (error: unknown) {
        await client.query('ROLLBACK').catch(() => undefined);
        console.error('Não foi possível salvar a automação da fazenda:', error);
        response.status(503).json({ error: 'residence_unavailable' });
      } finally {
        client.release();
      }
    })();
  });
  app.post('/api/residential-buildings/:id/plant', requireAuth, (request, response) => {
    const userId = authenticatedUserIds.get(request);
    if (!residenceIdPattern.test(request.params.id)) {
      response.status(400).json({ error: 'invalid_residence' });
      return;
    }
    if (!userId) {
      response.status(401).json({ error: 'unauthorized' });
      return;
    }

    // Iniciar ou reiniciar durante o crescimento zera o contador; durante a colheita não é permitido.
    void pool
      .query<ResidentialBuildingRow>(
        `UPDATE all_buildings
         SET crop_phase = 'growing',
             crop_planted_day = (SELECT (world_time AT TIME ZONE 'UTC')::date FROM world_state WHERE id = 1),
             crop_ratio_sum = 0, crop_days = 0, crop_yield = 0, crop_harvested = 0
         WHERE id = $1 AND created_by = $2 AND building_type = ANY($3::text[]) AND status = 'completed'
           AND (crop_phase IS NULL OR crop_phase = 'growing')
         RETURNING ${ALL_BUILDING_COLUMNS}`,
        [request.params.id, userId, FARM_CROP_TYPES],
      )
      .then(async ({ rows }) => {
        if (!rows[0]) {
          const { rows: existing } = await pool.query<{
            created_by: string;
            building_type: string;
            status: string;
          }>('SELECT created_by, building_type, status FROM all_buildings WHERE id = $1', [
            request.params.id,
          ]);
          if (!existing[0]) {
            response.status(404).json({ error: 'residence_not_found' });
          } else if (existing[0].created_by !== userId) {
            response.status(403).json({ error: 'residence_not_owned' });
          } else if (!isFarmCropType(existing[0].building_type) || existing[0].status !== 'completed') {
            response.status(400).json({ error: 'cannot_plant' });
          } else {
            response.status(409).json({ error: 'harvest_in_progress' });
          }
          return;
        }

        response.json(mapResidentialBuilding(rows[0]));
        void publishCities().catch((error: unknown) => {
          console.error('O plantio foi registrado, mas a atualização do mundo falhou:', error);
        });
      })
      .catch((error: unknown) => {
        console.error('Não foi possível plantar:', error);
        response.status(503).json({ error: 'residence_unavailable' });
      });
  });
  app.put(
    '/api/residential-buildings/:id/galpao-automation',
    requireAuth,
    (request, response) => {
      const userId = authenticatedUserIds.get(request);
      const collectActive = request.body?.collectActive;
      const equalizationActive = request.body?.equalizationActive;
      const hasCollectionSetting = collectActive !== undefined;
      const hasEqualizationSetting = equalizationActive !== undefined;
      if (
        !residenceIdPattern.test(request.params.id) ||
        (!hasCollectionSetting && !hasEqualizationSetting) ||
        (hasCollectionSetting && typeof collectActive !== 'boolean') ||
        (hasEqualizationSetting && typeof equalizationActive !== 'boolean')
      ) {
        response.status(400).json({ error: 'invalid_galpao_automation' });
        return;
      }
      if (!userId) {
        response.status(401).json({ error: 'unauthorized' });
        return;
      }

      void (async () => {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
          const { rows } = await client.query<{
            building_type: ResidenceType;
            status: ResidentialBuilding['status'];
            created_by: string;
          }>(
            `SELECT building_type, status, created_by
             FROM all_buildings WHERE id = $1 FOR UPDATE`,
            [request.params.id],
          );
          const building = rows[0];
          if (!building) {
            await client.query('ROLLBACK');
            response.status(404).json({ error: 'residence_not_found' });
            return;
          }
          if (building.created_by !== userId) {
            await client.query('ROLLBACK');
            response.status(403).json({ error: 'residence_not_owned' });
            return;
          }
          if (building.building_type !== 'galpao') {
            await client.query('ROLLBACK');
            response.status(400).json({ error: 'not_a_galpao' });
            return;
          }
          if (building.status !== 'completed') {
            await client.query('ROLLBACK');
            response.status(409).json({ error: 'building_not_completed' });
            return;
          }
          const { rows: updated } = await client.query<{
            galpao_collect_active: boolean;
            galpao_equalization_active: boolean;
          }>(
            `UPDATE all_buildings
             SET galpao_collect_active = COALESCE($2, galpao_collect_active),
                 galpao_equalization_active = COALESCE($3, galpao_equalization_active)
             WHERE id = $1
             RETURNING galpao_collect_active, galpao_equalization_active`,
            [
              request.params.id,
              hasCollectionSetting ? collectActive : null,
              hasEqualizationSetting ? equalizationActive : null,
            ],
          );
          await client.query('COMMIT');
          response.json({
            collectActive: updated[0].galpao_collect_active,
            equalizationActive: updated[0].galpao_equalization_active,
          });
          void publishCities().catch((error: unknown) => {
            console.error('A coleta ativa do Galpão mudou, mas a atualização do mundo falhou:', error);
          });
        } catch (error) {
          await client.query('ROLLBACK').catch((rollbackError: unknown) => {
            console.error('Não foi possível reverter a coleta ativa do Galpão:', rollbackError);
          });
          throw error;
        } finally {
          client.release();
        }
      })().catch((error: unknown) => {
        console.error('Não foi possível atualizar a coleta ativa do Galpão:', error);
        if (!response.headersSent) {
          response.status(503).json({ error: 'galpao_automation_unavailable' });
        }
      });
    },
  );
  app.put('/api/residential-buildings/:id/warehouse-link', requireAuth, (request, response) => {
    const userId = authenticatedUserIds.get(request);
    const link = parseWarehouseLink(request.body);
    if (
      !residenceIdPattern.test(request.params.id) ||
      !link ||
      (link.warehouseId !== null && !residenceIdPattern.test(link.warehouseId)) ||
      (link.warehouseId === request.params.id && link.linked)
    ) {
      response.status(400).json({ error: 'invalid_warehouse_link' });
      return;
    }
    if (!userId) {
      response.status(401).json({ error: 'unauthorized' });
      return;
    }

    void (async () => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
        const { rows: sources } = await client.query<{
          building_type: ResidenceType;
          status: string;
          created_by: string;
          tile_x: number;
          tile_y: number;
        }>(
          `SELECT building_type, status, created_by, tile_x, tile_y
           FROM all_buildings WHERE id = $1 FOR UPDATE`,
          [request.params.id],
        );
        const source = sources[0];
        if (!source) {
          await client.query('ROLLBACK');
          response.status(404).json({ error: 'residence_not_found' });
          return;
        }
        if (source.created_by !== userId) {
          await client.query('ROLLBACK');
          response.status(403).json({ error: 'residence_not_owned' });
          return;
        }
        const warehouseExtension = isWarehouseExtension(source.building_type);
        if (
          !canLinkToWarehouse(source.building_type) ||
          source.status !== 'completed' ||
          (warehouseExtension && (!link.warehouseId || !link.linked))
        ) {
          await client.query('ROLLBACK');
          response.status(400).json({ error: 'invalid_warehouse_link' });
          return;
        }

        if (link.warehouseId !== null) {
          const { rows: targets } = await client.query<{
            building_type: ResidenceType;
            status: string;
            created_by: string;
            tile_x: number;
            tile_y: number;
          }>(
            `SELECT building_type, status, created_by, tile_x, tile_y
             FROM all_buildings WHERE id = $1 FOR SHARE`,
            [link.warehouseId],
          );
          const target = targets[0];
          if (
            !target ||
            !isStorageBuilding(target.building_type) ||
            (warehouseExtension && target.building_type !== 'warehouse') ||
            target.status !== 'completed'
          ) {
            await client.query('ROLLBACK');
            response.status(400).json({ error: 'invalid_warehouse_link' });
            return;
          }
          if (target.created_by !== userId) {
            await client.query('ROLLBACK');
            response.status(403).json({ error: 'warehouse_not_owned' });
            return;
          }
          if (
            !isWithinLinkRadius(
              { type: source.building_type, x: source.tile_x, y: source.tile_y },
              { type: target.building_type, x: target.tile_x, y: target.tile_y },
            )
          ) {
            await client.query('ROLLBACK');
            response.status(400).json({ error: 'warehouse_out_of_range' });
            return;
          }
          if (link.linked) {
            if (warehouseExtension) {
              await client.query(
                'DELETE FROM building_warehouse_links WHERE building_id = $1',
                [request.params.id],
              );
            }
            await client.query(
              `INSERT INTO building_warehouse_links (building_id, warehouse_id)
               VALUES ($1, $2) ON CONFLICT DO NOTHING`,
              [request.params.id, link.warehouseId],
            );
          } else {
            await client.query(
              'DELETE FROM building_warehouse_links WHERE building_id = $1 AND warehouse_id = $2',
              [request.params.id, link.warehouseId],
            );
          }
        } else {
          await client.query(
            'DELETE FROM building_warehouse_links WHERE building_id = $1',
            [request.params.id],
          );
        }

        const { rows } = await client.query<ResidentialBuildingRow>(
          `UPDATE all_buildings
           SET warehouse_id = (
             SELECT warehouse_id FROM building_warehouse_links
             WHERE building_id = all_buildings.id
             ORDER BY warehouse_id LIMIT 1
           )
           WHERE id = $1
           RETURNING ${ALL_BUILDING_COLUMNS}`,
          [request.params.id],
        );
        await client.query('COMMIT');
        response.json(mapResidentialBuilding(rows[0]));
        void publishCities().catch((error: unknown) => {
          console.error('O vínculo foi atualizado, mas a atualização do mundo falhou:', error);
        });
      } catch (error) {
        await client.query('ROLLBACK').catch((rollbackError: unknown) => {
          console.error('Não foi possível reverter a alteração de vínculo:', rollbackError);
        });
        throw error;
      } finally {
        client.release();
      }
    })().catch((error: unknown) => {
      console.error('Não foi possível atualizar o vínculo:', error);
      response.status(503).json({ error: 'residence_unavailable' });
    });
  });
  app.delete('/api/residential-buildings/:id', requireAuth, (request, response) => {
    const userId = authenticatedUserIds.get(request);
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        request.params.id,
      )
    ) {
      response.status(400).json({ error: 'invalid_residence' });
      return;
    }
    if (!userId) {
      response.status(401).json({ error: 'unauthorized' });
      return;
    }

    void (async () => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
        const { rows } = await client.query<{
          id: string;
          building_type: ResidenceType;
          building_number: number;
          tile_x: number;
          tile_y: number;
          created_by: string;
          status: ResidentialBuilding['status'];
        }>(
          `SELECT id, building_type, building_number, tile_x, tile_y, created_by, status
           FROM all_buildings WHERE id = $1 FOR UPDATE`,
          [request.params.id],
        );
        const building = rows[0];
        if (!building) {
          await client.query('ROLLBACK');
          response.status(404).json({ error: 'residence_not_found' });
          return;
        }
        if (building.created_by !== userId) {
          await client.query('ROLLBACK');
          response.status(403).json({ error: 'residence_not_owned' });
          return;
        }
        const { rows: reservationRows } = await client.query<{ has_reservations: boolean }>(
          `SELECT EXISTS (
             SELECT 1
             FROM export_import_offer_reservations reservation
             JOIN export_import_offers offer
               ON offer.id = reservation.offer_id
             WHERE reservation.source_building_id = $1
               AND offer.status = 'open' AND offer.remaining_quantity > 0
           ) AS has_reservations`,
          [building.id],
        );
        if (reservationRows[0]?.has_reservations) {
          await client.query('ROLLBACK');
          response.status(409).json({ error: 'export_import_stock_reserved' });
          return;
        }
        if (building.building_type === 'warehouse') {
          const { rows: extensionRows } = await client.query<{ has_extension: boolean }>(
            `SELECT EXISTS (
               SELECT 1
               FROM building_warehouse_links AS link
               JOIN all_buildings AS galpao ON galpao.id = link.building_id
               WHERE link.warehouse_id = $1
                 AND galpao.building_type = 'galpao'
             ) AS has_extension`,
            [building.id],
          );
          if (extensionRows[0]?.has_extension) {
            await client.query('ROLLBACK');
            response.status(409).json({ error: 'warehouse_has_extension' });
            return;
          }
        }
        const definition = getResidenceDefinition(building.building_type);
        if (!definition) throw new Error(`Tipo de construção inválido: ${building.building_type}`);
        if (definition.kind === 'residence' && building.status === 'completed') {
          const evacuation = await evacuateResidentsFromResidence(client, building.id);
          if (evacuation.status === 'insufficient_capacity') {
            await client.query('ROLLBACK');
            response.status(409).json({ error: 'residence_occupied' });
            return;
          }
        }
        const unitCosts = await getEstimatedMaterialUnitCosts(client, userId);
        const demolitionValue = estimateConstructionMaterialValue(
          definition.cost,
          unitCosts,
          new Map(),
        );
        const isMaster = await isMasterUser(userId);
        const materialsSpent =
          isMaster ||
          (building.building_type === 'warehouse' && building.building_number === 1)
            ? { wood: 0, stone: 0 }
            : definition.cost;
        await returnConstructionMaterials(
          client,
          userId,
          {
            id: building.id,
            building_type: building.building_type,
            tile_x: building.tile_x,
            tile_y: building.tile_y,
          },
          materialsSpent,
        );
        const day = await getCurrentWorldDay(client);
        const { rows: deletedBuildings } = await client.query<{ id: string }>(
          `DELETE FROM all_buildings
           WHERE id = $1 AND created_by = $2
           RETURNING id`,
          [building.id, userId],
        );
        if (!deletedBuildings[0]) {
          throw new Error(`A construção ${building.id} não foi removida.`);
        }
        await recordPlayerInvestment(client, userId, -demolitionValue, 'construction', day);
        await client.query('COMMIT');

        response.json({ id: building.id });
        void publishCities().catch((error: unknown) => {
          console.error('A residência foi demolida, mas a atualização do mundo falhou:', error);
        });
      } catch (error: unknown) {
        await client.query('ROLLBACK').catch((rollbackError: unknown) => {
          console.error('Não foi possível reverter a demolição da residência:', rollbackError);
        });
        throw error;
      } finally {
        client.release();
      }
    })().catch((error: unknown) => {
      console.error('Não foi possível demolir a residência:', error);
      response.status(503).json({ error: 'residence_demolition_unavailable' });
    });
  });
  app.post('/api/cities', requireAuth, requireMasterAuth, (request, response) => {
    const userId = authenticatedUserIds.get(request);
    const city = parseCityInput(request.body);
    if (!city) {
      response.status(400).json({ error: 'invalid_city' });
      return;
    }
    if (!userId) {
      response.status(401).json({ error: 'unauthorized' });
      return;
    }

    void createCityAssembly(city, userId)
      .then(({ city: createdCity, error }) => {
        if (!createdCity) {
          response.status(409).json({ error });
          return;
        }
        response.status(201).json(createdCity);
        void publishCities().catch((error: unknown) => {
          console.error('A assembleia foi criada, mas a atualização das cidades falhou:', error);
        });
      })
      .catch((error: unknown) => {
        console.error('Não foi possível criar a assembleia:', error);
        response.status(503).json({ error: 'city_creation_unavailable' });
      });
  });
  app.put('/api/cities/:id/zones', requireAuth, requireCityAdministrator(), (request, response) => {
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        request.params.id,
      )
    ) {
      response.status(400).json({ error: 'invalid_city' });
      return;
    }

    const zones = parseCityZones(request.body);
    if (!zones) {
      response.status(400).json({ error: 'invalid_zones' });
      return;
    }

    void replaceCityZones(request.params.id, zones)
      .then(({ city, error }) => {
        if (!city) {
          if (error === 'city_not_found') {
            response.status(404).json({ error });
          } else {
            response.status(409).json({
              error: error === 'invalid_zone' ? 'invalid_zones' : error,
            });
          }
          return;
        }
        response.json(city);
        void publishCities().catch((publishError: unknown) => {
          console.error('As regiões foram salvas, mas a atualização das cidades falhou:', publishError);
        });
      })
      .catch((error: unknown) => {
        console.error('Não foi possível salvar as regiões da cidade:', error);
        response.status(503).json({ error: 'city_zones_unavailable' });
      });
  });
  app.get('/api/roads/owned', requireAuth, (request, response) => {
    const userId = authenticatedUserIds.get(request);
    if (!userId) {
      response.status(401).json({ error: 'unauthorized' });
      return;
    }

    const cityIdQuery = request.query.cityId;
    if (cityIdQuery !== undefined && typeof cityIdQuery !== 'string') {
      response.status(400).json({ error: 'invalid_city' });
      return;
    }
    const cityId = typeof cityIdQuery === 'string' ? cityIdQuery : undefined;
    if (cityId !== undefined && !residenceIdPattern.test(cityId)) {
      response.status(400).json({ error: 'invalid_city' });
      return;
    }

    void (async () => {
      if (cityId !== undefined) {
        const { rows } = await pool.query<{ tile_x: number; tile_y: number }>(
          `SELECT tile_x, tile_y
           FROM road_tiles
           WHERE created_by = $1 AND city_id = $2
           ORDER BY tile_y, tile_x`,
          [userId, cityId],
        );
        response.json({
          roads: rows.map((row) => ({ x: row.tile_x, y: row.tile_y })),
        });
        return;
      }

      const { rows } = await pool.query<{
        city_id: string;
        road_count: number;
        tile_x: number;
        tile_y: number;
      }>(
        `SELECT owned.city_id, owned.road_count, first_road.tile_x, first_road.tile_y
         FROM (
           SELECT city_id, COUNT(*)::int AS road_count
           FROM road_tiles
           WHERE created_by = $1
           GROUP BY city_id
         ) AS owned
         CROSS JOIN LATERAL (
           SELECT tile_x, tile_y
           FROM road_tiles
           WHERE created_by = $1 AND city_id = owned.city_id
           ORDER BY tile_y, tile_x
           LIMIT 1
         ) AS first_road
         ORDER BY owned.road_count DESC, owned.city_id`,
        [userId],
      );
      response.json({
        cities: rows.map((row) => ({
          cityId: row.city_id,
          count: row.road_count,
          firstRoad: { x: row.tile_x, y: row.tile_y },
        })),
      });
    })().catch((error: unknown) => {
      console.error('Não foi possível consultar as estradas do jogador:', error);
      response.status(503).json({ error: 'owned_roads_unavailable' });
    });
  });
  app.post('/api/roads', requireAuth, (request, response) => {
    const userId = authenticatedUserIds.get(request);
    const { path, error } = parseRoadPath(request.body);
    if (!path) {
      response.status(error === 'path_too_long' ? 413 : 400).json({ error });
      return;
    }
    if (!userId) {
      response.status(401).json({ error: 'unauthorized' });
      return;
    }

    void isMasterUser(userId)
      .then((isMaster) =>
        createRoadPath(
          path,
          userId,
          isMaster,
          authenticatedMunicipalityCityIds.get(request),
        ),
      )
      .then((result) => {
        if (result.roads === null) {
          response.status(
            result.error === 'insufficient_road_funds'
              ? 402
              : result.error === 'wrong_municipality'
                ? 403
                : 409,
          ).json({ error: result.error });
          return;
        }
        response.status(201).json({
          roads: result.roads,
          balance: result.balance,
          constructionCost: result.constructionCost,
          roadsBuilt: result.roadsBuilt,
        });
        void publishRoadUpdates(result.roadUpdates).catch((publishError: unknown) => {
          console.error('A estrada foi construída, mas a sincronização das estradas falhou:', publishError);
        });
      })
      .catch((creationError: unknown) => {
        console.error('Não foi possível construir a estrada:', creationError);
        response.status(503).json({ error: 'road_creation_unavailable' });
      });
  });
  app.delete('/api/roads', requireAuth, (request, response) => {
    const userId = authenticatedUserIds.get(request);
    const { path, error } = parseRoadPath(request.body);
    if (!path) {
      response.status(error === 'path_too_long' ? 413 : 400).json({ error });
      return;
    }
    if (!userId) {
      response.status(401).json({ error: 'unauthorized' });
      return;
    }

    void pool.connect().then(async (client) => {
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
        const removed: RoadPosition[] = [];
        const changesByCity = new Map<string, Omit<RoadTileRevisionChange, 'revision'>[]>();
        for (const position of path) {
          const { rows } = await client.query<{
            tile_x: number;
            tile_y: number;
            city_id: string;
          }>(
            `DELETE FROM road_tiles
             WHERE tile_x = $1 AND tile_y = $2 AND created_by = $3
             RETURNING tile_x, tile_y, city_id`,
            [position.x, position.y, userId],
          );
          if (rows[0]) {
            const roadPosition = { x: rows[0].tile_x, y: rows[0].tile_y };
            removed.push(roadPosition);
            const cityChanges = changesByCity.get(rows[0].city_id) ?? [];
            cityChanges.push({ ...roadPosition, operation: 'remove' });
            changesByCity.set(rows[0].city_id, cityChanges);
          }
        }

        if (removed.length === 0) {
          const existing = await client.query(
            `SELECT 1
             FROM road_tiles AS road
             JOIN unnest($1::integer[], $2::integer[]) AS position(x, y)
               ON road.tile_x = position.x AND road.tile_y = position.y
             LIMIT 1`,
            [path.map(({ x }) => x), path.map(({ y }) => y)],
          );
          await client.query('COMMIT');
          response
            .status(existing.rowCount ? 403 : 404)
            .json({ error: existing.rowCount ? 'road_not_owned' : 'road_not_found' });
          return;
        }

        const roadUpdates = await recordRoadTileChanges(client, changesByCity);
        await client.query('COMMIT');
        response.json({ removed });
        void publishRoadUpdates(roadUpdates).catch((publishError: unknown) => {
          console.error('As estradas foram demolidas, mas a sincronização falhou:', publishError);
        });
      } catch (demolitionError) {
        await client.query('ROLLBACK').catch((rollbackError: unknown) => {
          console.error('Não foi possível reverter a demolição das estradas:', rollbackError);
        });
        console.error('Não foi possível demolir as estradas:', demolitionError);
        response.status(503).json({ error: 'road_demolition_unavailable' });
      } finally {
        client.release();
      }
    }).catch((connectionError: unknown) => {
      console.error('Não foi possível iniciar a demolição das estradas:', connectionError);
      response.status(503).json({ error: 'road_demolition_unavailable' });
    });
  });
  app.delete('/api/roads/:x/:y', requireAuth, (request, response) => {
    const userId = authenticatedUserIds.get(request);
    const { x, y } = request.params;
    if (!/^(0|[1-9]\d*)$/.test(x) || !/^(0|[1-9]\d*)$/.test(y)) {
      response.status(400).json({ error: 'invalid_road' });
      return;
    }

    const tileX = Number(x);
    const tileY = Number(y);
    if (
      !Number.isSafeInteger(tileX) ||
      !Number.isSafeInteger(tileY) ||
      tileX >= MAP.width ||
      tileY >= MAP.height
    ) {
      response.status(400).json({ error: 'invalid_road' });
      return;
    }
    if (!userId) {
      response.status(401).json({ error: 'unauthorized' });
      return;
    }

    void pool.connect().then(async (client) => {
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
        const { rows } = await client.query<{
          tile_x: number;
          tile_y: number;
          city_id: string;
        }>(
          `DELETE FROM road_tiles
           WHERE tile_x = $1 AND tile_y = $2 AND created_by = $3
           RETURNING tile_x, tile_y, city_id`,
          [tileX, tileY, userId],
        );
        if (!rows[0]) {
          const existing = await client.query(
            `SELECT 1 FROM road_tiles WHERE tile_x = $1 AND tile_y = $2`,
            [tileX, tileY],
          );
          await client.query('COMMIT');
          response
            .status(existing.rowCount ? 403 : 404)
            .json({ error: existing.rowCount ? 'road_not_owned' : 'road_not_found' });
          return;
        }

        const roadUpdates = await recordRoadTileChanges(
          client,
          new Map([
            [
              rows[0].city_id,
              [{ x: rows[0].tile_x, y: rows[0].tile_y, operation: 'remove' as const }],
            ],
          ]),
        );
        await client.query('COMMIT');
        response.json({ x: rows[0].tile_x, y: rows[0].tile_y });
        void publishRoadUpdates(roadUpdates).catch((error: unknown) => {
          console.error('A estrada foi demolida, mas a sincronização falhou:', error);
        });
      } catch (error) {
        await client.query('ROLLBACK').catch((rollbackError: unknown) => {
          console.error('Não foi possível reverter a demolição da estrada:', rollbackError);
        });
        console.error('Não foi possível demolir a estrada:', error);
        response.status(503).json({ error: 'road_demolition_unavailable' });
      } finally {
        client.release();
      }
    }).catch((error: unknown) => {
      console.error('Não foi possível iniciar a demolição da estrada:', error);
      response.status(503).json({ error: 'road_demolition_unavailable' });
    });
  });
  app.patch('/api/cities/:id', requireAuth, requireMasterAuth, (request, response) => {
    const name =
      typeof request.body?.name === 'string' ? request.body.name.trim() : '';
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        request.params.id,
      ) ||
      name.length === 0 ||
      name.length > 80
    ) {
      response.status(400).json({ error: 'invalid_city' });
      return;
    }

    void pool
      .query<{ id: string; name: string }>(
        `UPDATE city_assemblies SET name = $1 WHERE id = $2 RETURNING id, name`,
        [name, request.params.id],
      )
      .then(({ rows }) => {
        const city = rows[0];
        if (!city) {
          response.status(404).json({ error: 'city_not_found' });
          return;
        }
        response.json(city);
        void publishCities().catch((error: unknown) => {
          console.error('O nome da cidade foi salvo, mas a atualização falhou:', error);
        });
      })
      .catch((error: unknown) => {
        console.error('Não foi possível atualizar o nome da cidade:', error);
        response.status(503).json({ error: 'city_update_unavailable' });
      });
  });
  app.patch('/api/cities/:id/minimum-wage', requireAuth, requireCityAdministrator(), (request, response) => {
    const minimumWage = parseCityMinimumWage(request.body?.minimumWage);
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        request.params.id,
      ) ||
      minimumWage === null
    ) {
      response.status(400).json({ error: 'invalid_minimum_wage' });
      return;
    }

    void (async () => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
        const { rows } = await client.query<{ id: string; minimum_wage: number }>(
          `UPDATE city_assemblies
           SET minimum_wage = $1
           WHERE id = $2
           RETURNING id, minimum_wage`,
          [minimumWage, request.params.id],
        );
        const city = rows[0];
        if (!city) {
          await client.query('ROLLBACK');
          response.status(404).json({ error: 'city_not_found' });
          return;
        }
        await client.query(
          `UPDATE all_buildings
           SET wage = $1
           WHERE city_id = $2 AND wage < $1`,
          [city.minimum_wage, city.id],
        );
        await client.query('COMMIT');
        response.json({ id: city.id, minimumWage: city.minimum_wage });
        void publishCities().catch((error: unknown) => {
          console.error('O salário mínimo foi salvo, mas a atualização das cidades falhou:', error);
        });
      } catch (error: unknown) {
        await client.query('ROLLBACK').catch((rollbackError: unknown) => {
          console.error('Não foi possível reverter o salário mínimo da cidade:', rollbackError);
        });
        console.error('Não foi possível atualizar o salário mínimo da cidade:', error);
        response.status(503).json({ error: 'minimum_wage_update_unavailable' });
      } finally {
        client.release();
      }
    })().catch((error: unknown) => {
      console.error('Não foi possível iniciar a atualização do salário mínimo:', error);
      response.status(503).json({ error: 'minimum_wage_update_unavailable' });
    });
  });
  app.delete('/api/cities/:id', requireAuth, (request, response) => {
    const userId = authenticatedUserIds.get(request);
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        request.params.id,
      )
    ) {
      response.status(400).json({ error: 'invalid_city' });
      return;
    }
    if (!userId) {
      response.status(401).json({ error: 'unauthorized' });
      return;
    }

    void (async () => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock($1)', [583921303]);
        const { rows: cityRows } = await client.query<{ id: string; created_by: string }>(
          'SELECT id, created_by FROM city_assemblies WHERE id = $1 FOR UPDATE',
          [request.params.id],
        );
        const city = cityRows[0];
        if (!city) {
          await client.query('ROLLBACK');
          response.status(404).json({ error: 'city_not_found' });
          return;
        }
        if (city.created_by !== userId) {
          await client.query('ROLLBACK');
          response.status(403).json({ error: 'city_not_owned' });
          return;
        }
        const { rows: populationRows } = await client.query<{
          occupants: number;
          recorded_population: number;
        }>(
          `SELECT
             COALESCE((SELECT SUM(occupants)::int FROM all_buildings WHERE city_id = $1), 0)
               AS occupants,
             COALESCE((SELECT SUM(people)::int
                       FROM resident_population_groups population
                       JOIN all_buildings home ON home.id = population.residence_id
                       WHERE home.city_id = $1), 0)
               + (SELECT COUNT(*)::int FROM extraordinary_residents WHERE city_id = $1)
               AS recorded_population`,
          [city.id],
        );
        if (
          (populationRows[0]?.occupants ?? 0) > 0 ||
          (populationRows[0]?.recorded_population ?? 0) > 0
        ) {
          await client.query('ROLLBACK');
          response.status(409).json({ error: 'city_population_remains' });
          return;
        }
        const { rows: buildings } = await client.query<{
          building_type: ResidenceType;
          created_by: string;
        }>(
          `SELECT building_type, created_by
           FROM all_buildings
           WHERE city_id = $1
           FOR UPDATE`,
          [city.id],
        );
        const { rows: extensionLinkRows } = await client.query<{
          has_external_extension: boolean;
        }>(
          `SELECT EXISTS (
             SELECT 1
             FROM building_warehouse_links AS link
             JOIN all_buildings AS galpao ON galpao.id = link.building_id
             JOIN all_buildings AS warehouse ON warehouse.id = link.warehouse_id
             WHERE galpao.building_type = 'galpao'
               AND (
                 (galpao.city_id = $1 AND warehouse.city_id IS DISTINCT FROM $1)
                 OR (warehouse.city_id = $1 AND galpao.city_id IS DISTINCT FROM $1)
               )
           ) AS has_external_extension`,
          [city.id],
        );
        if (extensionLinkRows[0]?.has_external_extension) {
          await client.query('ROLLBACK');
          response.status(409).json({ error: 'city_has_linked_warehouse_extension' });
          return;
        }
        const costsByPlayer = new Map<string, Map<string, number>>();
        const demolitionValues = new Map<string, number>();
        for (const building of buildings) {
          const definition = getResidenceDefinition(building.building_type);
          if (!definition) {
            throw new Error(`Tipo de construção inválido: ${building.building_type}`);
          }
          let unitCosts = costsByPlayer.get(building.created_by);
          if (!unitCosts) {
            unitCosts = await getEstimatedMaterialUnitCosts(client, building.created_by);
            costsByPlayer.set(building.created_by, unitCosts);
          }
          demolitionValues.set(
            building.created_by,
            (demolitionValues.get(building.created_by) ?? 0) +
              estimateConstructionMaterialValue(definition.cost, unitCosts, new Map()),
          );
        }
        const day = buildings.length > 0 ? await getCurrentWorldDay(client) : undefined;
        for (const [buildingOwner, value] of demolitionValues) {
          await recordPlayerInvestment(
            client,
            buildingOwner,
            -value,
            'construction',
            day,
          );
        }
        const { rows: municipalAccountRows } = await client.query<{ account_id: string }>(
          'SELECT account_id FROM municipality_accounts WHERE city_id = $1',
          [city.id],
        );
        const municipalAccountId = municipalAccountRows[0]?.account_id;
        if (municipalAccountId) {
          await client.query('DELETE FROM player_building_counters WHERE user_id = $1', [municipalAccountId]);
          await client.query('DELETE FROM player_warehouse_claims WHERE user_id = $1', [municipalAccountId]);
          await client.query('DELETE FROM player_rank_metrics WHERE user_id = $1', [municipalAccountId]);
          await client.query('DELETE FROM player_investment_history WHERE user_id = $1', [municipalAccountId]);
          await client.query('DELETE FROM product_cost_history WHERE user_id = $1', [municipalAccountId]);
          await client.query('DELETE FROM player_product_costs WHERE user_id = $1', [municipalAccountId]);
          await client.query('DELETE FROM player_wallets WHERE user_id = $1', [municipalAccountId]);
        }
        await client.query(
          `DELETE FROM export_import_offers offer
           WHERE offer.seller_center_id IN (
             SELECT center.id FROM all_buildings center
             WHERE center.city_id = $1 AND center.building_type = 'export_import_center'
           )
           OR offer.id IN (
             SELECT reservation.offer_id
             FROM export_import_offer_reservations reservation
             JOIN all_buildings source ON source.id = reservation.source_building_id
             WHERE source.city_id = $1
           )`,
          [city.id],
        );
        const { rows: deletedCities } = await client.query<{ id: string }>(
          `DELETE FROM city_assemblies
           WHERE id = $1 AND created_by = $2
           RETURNING id`,
          [city.id, userId],
        );
        if (!deletedCities[0]) throw new Error(`A cidade ${city.id} não foi removida.`);
        await client.query('COMMIT');

        response.json(deletedCities[0]);
        void publishCities().catch((error: unknown) => {
          console.error('A construção foi demolida, mas a atualização das cidades falhou:', error);
        });
      } catch (error: unknown) {
        await client.query('ROLLBACK').catch((rollbackError: unknown) => {
          console.error('Não foi possível reverter a demolição da cidade:', rollbackError);
        });
        throw error;
      } finally {
        client.release();
      }
    })().catch((error: unknown) => {
      console.error('Não foi possível demolir a construção:', error);
      response.status(503).json({ error: 'city_demolition_unavailable' });
    });
  });
  app.get('/api/master/online-players', requireAuth, requireMasterAuth, (_request, response) => {
    void (async () => {
      await redis.zRemRangeByScore(PRESENCE_KEY, '-inf', Date.now());
      const entries = await redis.zRange(PRESENCE_KEY, 0, -1);
      const connections = new Map<string, number>();
      for (const entry of entries) {
        const id = entry.split('|')[0];
        if (id && id !== 'unknown') connections.set(id, (connections.get(id) ?? 0) + 1);
      }
      const { rows } = connections.size
        ? await authPool.query<{ id: string; name: string | null; email: string | null }>(
            'SELECT id, name, email FROM "user" WHERE id::text = ANY($1::text[])',
            [[...connections.keys()]],
          )
        : { rows: [] };
      response.json({
        players: rows
          .map((row) => ({
            id: row.id,
            name: row.name || row.email || row.id,
            email: row.email ?? '',
            connections: connections.get(row.id) ?? 1,
          }))
          .sort((a, b) => a.name.localeCompare(b.name)),
      });
    })().catch((error: unknown) => {
      console.error('Não foi possível listar os jogadores online:', error);
      response.status(503).json({ error: 'players_unavailable' });
    });
  });
  app.post('/api/master/time-scale', requireAuth, requireMasterAuth, (request, response) => {
    const timeScale = (request.body as { timeScale?: unknown } | undefined)?.timeScale;
    if (!isValidTimeScale(timeScale)) {
      response.status(400).json({ error: 'invalid_time_scale' });
      return;
    }
    // O mesmo UPDATE avança o relógio com a velocidade antiga antes de gravar a nova.
    void pool
      .query(
        `UPDATE world_state
         SET world_time = world_time
               + GREATEST(0, EXTRACT(EPOCH FROM (clock_timestamp() - last_real_at)))
                 * time_scale * INTERVAL '1 second',
             last_real_at = clock_timestamp(),
             time_scale = $1
         WHERE id = 1`,
        [timeScale],
      )
      .then(() => publishSnapshot())
      .then(() => response.json({ timeScale }))
      .catch((error: unknown) => {
        console.error('Não foi possível alterar a velocidade do mundo:', error);
        response.status(503).json({ error: 'time_scale_unavailable' });
      });
  });
  app.post('/api/master/grant-money', requireAuth, requireMasterAuth, (request, response) => {
    const userId = authenticatedUserIds.get(request);
    const amount = parseMasterGrant((request.body as { amount?: unknown } | undefined)?.amount);
    if (!userId || amount === null) {
      response.status(400).json({ error: 'invalid_amount' });
      return;
    }
    void pool
      .query<{ balance: number }>(
        `INSERT INTO player_wallets (user_id, balance) VALUES ($1, $2::numeric + $3::numeric)
         ON CONFLICT (user_id) DO UPDATE SET balance = player_wallets.balance + $3::numeric
         RETURNING balance`,
        [userId, STARTING_BALANCE, amount],
      )
      .then(({ rows }) => response.json({ balance: rows[0].balance }))
      .catch((error: unknown) => {
        console.error('Não foi possível adicionar dinheiro:', error);
        response.status(503).json({ error: 'wallet_unavailable' });
      });
  });
  app.post('/api/master/reset', requireAuth, requireMasterAuth, (request, response) => {
    if (
      typeof request.body !== 'object' ||
      request.body === null ||
      request.body.confirmReset !== true
    ) {
      response.status(400).json({ error: 'reset_confirmation_required' });
      return;
    }
    void (async () => {
      try {
        const playersReset = await resetWorldState();
        try {
          await publishCities(true);
          await publishSnapshot();
        } catch (error) {
          console.error('O mundo foi resetado, mas não foi possível sincronizar os clientes:', error);
          response.status(503).json({ error: 'reset_applied_sync_failed' });
          return;
        }
        response.json({ playersReset, balance: RESET_BALANCE });
      } catch (error) {
        console.error('Não foi possível resetar o mundo:', error);
        response.status(503).json({ error: 'server_reset_unavailable' });
      }
    })();
  });
  app.post('/api/account/reset', requireAuth, (request, response) => {
    const userId = authenticatedActorIds.get(request);
    if (!userId) {
      response.status(401).json({ error: 'unauthorized' });
      return;
    }
    if (
      typeof request.body !== 'object' ||
      request.body === null ||
      request.body.confirmReset !== true
    ) {
      response.status(400).json({ error: 'reset_confirmation_required' });
      return;
    }
    void (async () => {
      try {
        if (await isMasterUser(userId)) {
          response.status(403).json({ error: 'master_cannot_reset_account' });
          return;
        }
        const result = await resetPlayerState(userId);
        try {
          await publishCities();
          await publishRoadUpdates(result.roadUpdates);
          await publishSnapshot();
        } catch (error) {
          console.error('A conta foi resetada, mas não foi possível sincronizar o mundo:', error);
          response.status(503).json({ error: 'reset_applied_sync_failed' });
          return;
        }
        response.json({
          balance: STARTING_BALANCE,
          buildingsRemoved: result.buildingsRemoved,
          roadsRemoved: result.roadsRemoved,
        });
      } catch (error) {
        if (error instanceof Error && error.message === 'residents_need_housing') {
          response.status(409).json({ error: 'residents_need_housing' });
          return;
        }
        console.error('Não foi possível resetar a conta do jogador:', error);
        response.status(503).json({ error: 'account_reset_unavailable' });
      }
    })();
  });
  app.get('/api/world', requireAuth, (_request, response) => {
    void getSnapshot()
      .then((snapshot) => response.json(snapshot))
      .catch((error: unknown) => {
        console.error('Não foi possível consultar o estado do mundo:', error);
        response.status(503).json({ error: 'world_unavailable' });
      });
  });

  const webRoot = resolve(process.cwd(), 'dist');
  app.use(
    express.static(webRoot, {
      index: false,
      maxAge: '1d',
      setHeaders: (response, filePath) => {
        if (filePath.endsWith('.jxl')) {
          response.setHeader('Content-Type', 'image/jxl');
        }
        if (/[\\/]assets[\\/].+-[A-Za-z0-9_-]{8,}\.(?:js|css)$/.test(filePath)) {
          response.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      },
    }),
  );
  app.get('*', (_request, response) => {
    response.setHeader('Cache-Control', 'no-cache');
    response.sendFile(resolve(webRoot, 'index.html'));
  });

  server.on('upgrade', (request, socket, head) => {
    void (async () => {
      const url = new URL(request.url ?? '/', 'http://localhost');
      if (url.pathname !== '/ws') {
        rejectWebSocketUpgrade(socket, 404);
        return;
      }

      const token = url.searchParams.get('token');
      const wsUserId = token ? await verifyAccessToken(token, auth) : null;
      if (!wsUserId) {
        rejectWebSocketUpgrade(socket, 401);
        return;
      }
      const municipalityCityId = url.searchParams.get('municipalityCityId');
      let ownerId = wsUserId;
      if (municipalityCityId !== null) {
        if (
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
            municipalityCityId,
          )
        ) {
          rejectWebSocketUpgrade(socket, 400);
          return;
        }
        const municipalityAccountId = await getMunicipalityAccountForMayor(
          municipalityCityId,
          wsUserId,
        );
        if (!municipalityAccountId) {
          rejectWebSocketUpgrade(socket, 403);
          return;
        }
        ownerId = municipalityAccountId;
      }

      websocketServer.handleUpgrade(request, socket, head, (websocket) => {
        websocketUsers.set(websocket, wsUserId);
        websocketOwnerIds.set(websocket, ownerId);
        websocketReconnects.set(websocket, url.searchParams.get('reconnect') === '1');
        websocketWorldDeltaSupport.set(
          websocket,
          url.searchParams.get('worldUpdates') === 'delta-v1',
        );
        websocketCityRoadSyncSupport.set(
          websocket,
          url.searchParams.get('roadSync') === 'city-v1',
        );
        websocketCityBuildingSyncSupport.set(
          websocket,
          url.searchParams.get('buildingSync') === 'city-v1',
        );
        websocketServer.emit('connection', websocket, request);
      });
    })().catch((error: unknown) => {
      console.error('Não foi possível autenticar a conexão WebSocket:', error);
      rejectWebSocketUpgrade(socket, 503);
    });
  });

  websocketServer.on('connection', (websocket) => {
    clients.add(websocket);
    websocketWorldInitialized.set(websocket, false);
    websocketVisibleBuildingIds.set(websocket, new Set());
    const connectedAt = Date.now();
    websocketTrafficLastAccountedAt.set(websocket, connectedAt);
    recordWebSocketTrafficCounter(connectedAt, 'connections', 1);
    if (websocketReconnects.get(websocket)) {
      recordWebSocketTrafficCounter(connectedAt, 'reconnections', 1);
    }
    const presenceId = `${websocketUsers.get(websocket) ?? 'unknown'}|${randomUUID()}`;
    let presenceTimer: NodeJS.Timeout;

    websocket.on('message', (data) => {
      let message: unknown;
      try {
        message = JSON.parse(data.toString());
      } catch (error) {
        console.error('Não foi possível interpretar uma mensagem WebSocket do jogador:', error);
        return;
      }
      if (!isRoadViewRequest(message)) {
        console.error('O jogador enviou uma solicitação de viewpoint inválida.');
        return;
      }
      websocketRoadViewRequestId.set(websocket, message.requestId);
      void handleRoadViewRequest(websocket, message).catch((error: unknown) => {
        console.error('Não foi possível sincronizar as estradas do viewpoint:', error);
        if (websocket.readyState === WebSocket.OPEN) {
          const errorPayload = JSON.stringify({
            type: 'road_sync_error',
            message: 'Não foi possível sincronizar as estradas da cidade.',
          });
          websocket.send(errorPayload);
          recordWebSocketMessage('cityRoadUpdate', errorPayload);
        }
      });
    });

    const registerPresence = async () => {
      await redis.zAdd(PRESENCE_KEY, {
        score: Date.now() + PRESENCE_TTL_MS,
        value: presenceId,
      });
    };

    void registerPresence()
      .then(async () => {
        const snapshotPayload = JSON.stringify(await getSnapshot());
        websocket.send(snapshotPayload);
        recordWebSocketMessage('snapshot', snapshotPayload);
        await withWorldSyncLock(async (assertOwned) => {
          const world = await getWorldEntities();
          const cachedState = await redis.get(WORLD_SYNC_STATE_KEY);
          let revision = 0;
          if (cachedState !== null) {
            try {
              const parsed: unknown = JSON.parse(cachedState);
              if (isWorldSyncState(parsed)) {
                revision = parsed.revision;
              }
            } catch (error) {
              console.error('Não foi possível ler a revisão sincronizada do mundo:', error);
            }
          }
          assertOwned();
          const initialWorld: FullWorldUpdate = {
            type: 'cities',
            revision,
            cities: world.cities,
            buildings: websocketCityBuildingSyncSupport.get(websocket)
              ? []
              : await getLegacyResidentialBuildings(),
            ...(!websocketCityRoadSyncSupport.get(websocket)
              ? { roads: await getAllRoadTiles() }
              : {}),
          };
          const worldPayload = JSON.stringify(
            createPlayerWorldUpdate(
              initialWorld,
              websocketUsers.get(websocket),
            ),
          );
          websocket.send(worldPayload);
          recordWebSocketMessage('worldUpdate', worldPayload);
          websocketWorldRevision.set(websocket, revision);
          websocketWorldInitialized.set(websocket, true);
        });
        await publishSnapshot();
        presenceTimer = setInterval(() => {
          void registerPresence().catch((error: unknown) => {
            console.error('Não foi possível renovar a presença do jogador:', error);
            websocket.close(1011, 'Falha ao atualizar presença');
          });
        }, 10_000);
      })
      .catch((error: unknown) => {
        console.error('Não foi possível registrar a presença do jogador:', error);
        websocket.close(1011, 'Falha ao registrar presença');
      });

    websocket.on('close', () => {
      accountWebSocketConnectionTime(websocket, Date.now());
      clients.delete(websocket);
      clearInterval(presenceTimer);
      void redis
        .zRem(PRESENCE_KEY, presenceId)
        .then(publishSnapshot)
        .catch((error: unknown) => console.error('Não foi possível remover a presença:', error));
    });
    websocket.on('error', (error) => console.error('WebSocket:', error));
  });

  const { rowCount: clockBaselineRowCount } = await pool.query(
    `UPDATE world_state
     SET last_real_at = clock_timestamp()
     WHERE id = 1`,
  );
  if (clockBaselineRowCount !== 1) {
    throw new Error('Não foi possível inicializar a referência do relógio global.');
  }

  let tickRunning = false;
  const clockTimer = setInterval(() => {
    if (tickRunning) return;
    tickRunning = true;
    void redis
      .set(CLOCK_LEADER_KEY, INSTANCE_ID, { NX: true, EX: 2 })
      .then(async (leader) => {
        if (!leader) return;
        try {
          await advanceClock();
        } finally {
          await redis.eval(
            "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end",
            { keys: [CLOCK_LEADER_KEY], arguments: [INSTANCE_ID] },
          );
        }
      })
      .catch((error: unknown) => console.error('Falha ao avançar o relógio do mundo:', error))
      .finally(() => {
        tickRunning = false;
      });
  }, 1000);

  server.listen(PORT, '0.0.0.0', () => {
    console.info(`Valdora online em http://localhost:${PORT}`);
  });

  const shutdown = () => {
    clearInterval(clockTimer);
    clearInterval(websocketTrafficTimer);
    const disconnectedAt = Date.now();
    for (const websocket of clients) {
      accountWebSocketConnectionTime(websocket, disconnectedAt);
    }
    void flushWebSocketTraffic().finally(() => {
      websocketServer.close();
      server.close(() => {
        const poolShutdowns = [...new Set([pool, authPool])].map((databasePool) =>
          databasePool.end(),
        );
        void Promise.all([redis.quit(), subscriber.quit(), ...poolShutdowns]).then(() => {
          process.exit(0);
        });
      });
    });
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

start().catch(async (error: unknown) => {
  console.error('Não foi possível iniciar o servidor do mundo:', error);
  const poolShutdowns = [...new Set([pool, authPool])].map((databasePool) =>
    databasePool.end(),
  );
  await Promise.allSettled([redis.quit(), subscriber.quit(), ...poolShutdowns]);
  process.exitCode = 1;
});
