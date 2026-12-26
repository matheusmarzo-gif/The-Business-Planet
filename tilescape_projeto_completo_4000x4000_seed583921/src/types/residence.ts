import type { CityAssembly, ConstructionCategory } from './city.js';
import {
  type Crop,
  type FarmAutomationSettings,
  type FarmCropRule,
} from './farming.js';
import { ASSEMBLY_SIZE, isFootprintInCityZone, MUNICIPAL_AREA_RADIUS } from './city.js';
import type { RoadTile } from './road.js';
import { isCurrencyAmount, roundCurrency } from './currency.js';
import { BUILDING_CONFIGS, GAME_RULES } from '../generated/gameConfig.js';
import { getStockCapacity, type StockLevels } from './stockCapacity.js';

export const MIN_WORKER_TECHNIQUE = 10;
export const MAX_WORKER_TECHNIQUE = 90;
export const DEFAULT_MIN_WORKER_TECHNIQUE = MIN_WORKER_TECHNIQUE;
export const MAX_WORK_POINTS_TARGET = 1_000_000_000;

export type ResidenceType = keyof typeof BUILDING_CONFIGS;
export const RURAL_RESIDENCE_INCOME_PRODUCT_IDS = [
  'wood',
  'stone',
  'tools',
  'charcoal',
] as const;

export const SHOP_TYPES = [
  'shop_rice',
  'shop_potato',
  'shop_corn',
  'shop_barley',
  'shop_wheat',
  'shop_butcher',
  'shop_fish',
  'shop_milk',
  'shop_sugar',
  'shop_vegetables',
  'shop_salt',
  'shop_spices',
  'shop_bread',
  'shop_cheese',
  'shop_chocolate',
  'shop_fruit',
  'shop_clothing',
  'shop_furniture',
  'shop_utilities',
  'shop_glass',
  'shop_olive_oil',
  'shop_tobacco',
  'shop_alcohol',
  'shop_wine',
  'shop_tincture',
  'shop_carpet',
  'shop_porcelain',
  'shop_artwork',
  'shop_jewelry',
  'shop_rarities',
] as const satisfies readonly ResidenceType[];
export type BuildingKind =
  | 'residence'
  | 'farm'
  | 'shop'
  | 'warehouse'
  | 'fishery'
  | 'resource'
  | 'workshop'
  | 'industry'
  | 'school';

// Categoria da barra de construção em que cada tipo aparece.
export const KIND_CATEGORY: Record<BuildingKind, ConstructionCategory> = {
  residence: 'residencias',
  farm: 'fazendas',
  shop: 'comerciais',
  warehouse: 'industrias',
  industry: 'industrias',
  school: 'prefeitura',
  fishery: 'artesanais',
  workshop: 'artesanais',
  resource: 'recursos',
};

const LOCAL_DEMAND_CATEGORIES: readonly ConstructionCategory[] = [
  'artesanais',
  'comerciais',
  'recursos',
  'industrias',
];
const LOCAL_DEMAND_RURAL_RESIDENCES: readonly ResidenceType[] = [
  'chacara',
  'casa_rural',
  'carvoaria_rural',
  'ferramentaria_rural',
];

export function supportsLocalDemand(kind: BuildingKind, type?: ResidenceType): boolean {
  return (
    type !== 'galpao' &&
    (kind === 'farm' ||
      (type !== undefined && LOCAL_DEMAND_RURAL_RESIDENCES.includes(type)) ||
      LOCAL_DEMAND_CATEGORIES.includes(KIND_CATEGORY[kind]))
  );
}

// 'accumulate': 1 unidade a cada N Work Points, com resto acumulado.
// 'chance': Work Points/N é a produção esperada em unidades (parte inteira é certa).
// 'batch': cada N Work Points gera um lote; uma fração restante é a chance de outro lote.
export interface ProductionRule {
  mode: 'accumulate' | 'chance' | 'batch';
  workPointsPerUnit: number;
  batchSize?: number;
  batchWood?: number;
  batchIron?: number;
  batchCharcoal?: number;
  batchTools?: number;
  batchStockProductId?: string;
  batchStockAmount?: number;
  batchInputs?: Record<string, number>;
  batchInputRates?: Record<string, number>;
  bonusUnitsPerBatch?: number;
  bonusUnitProbability?: number;
}

export interface SelectableOutputProduct {
  workPointsPerUnit: number;
  stockCapacity: number;
}

export type ResidentialBuildingStatus = 'under_construction' | 'completed';

export interface ResidenceCost {
  wood: number;
  stone: number;
  iron?: number;
  steel?: number;
}

export interface ConstructionMaterialStock {
  buildingId: string;
  productId: 'wood' | 'stone' | 'iron' | 'steel';
  quantity: number;
}

export interface ConstructionMaterialWithdrawal {
  buildingId: string;
  productId: 'wood' | 'stone' | 'iron' | 'steel';
  quantity: number;
}

export interface ResidenceDefinition {
  type: ResidenceType;
  kind: BuildingKind;
  requiredZone: 'urban' | 'rural';
  requiresRoad: boolean;
  name: string;
  asset: string;
  width: number;
  height: number;
  capacity: number;
  localAppeal: number;
  cost: ResidenceCost;
  workPoints: number;
  maxWorkers: number;
  stockProduct?: string;
  stockProductId?: string;
  stockCapacity?: number;
  selectableOutputProducts?: Readonly<Record<string, SelectableOutputProduct>>;
  defaultOutputProductId?: string;
  fixedResidentWorkers?: boolean;
  allowResidentEducation?: boolean;
  chargesRent?: boolean;
  cropRule?: FarmCropRule;
  // Estoques máximos de insumos guardados pela construção.
  toolCapacity?: number;
  woodCapacity?: number;
  ironCapacity?: number;
  charcoalCapacity?: number;
  // Estoque de cana recebido por armazém e consumido pela Casa de Engenho.
  sugarcaneCapacity?: number;
  inputCapacities?: Record<string, number>;
  selectableInputProductIds?: readonly string[];
  defaultInputProductId?: string;
  salesPerWorkerPerDay?: number;
  salesWorkPointsPerUnit?: number;
  // Demanda diária de Ferramentas por funcionário (valores abaixo de 1 são probabilidade).
  toolDemandPerWorker?: number;
  production?: ProductionRule;
  // Exige pelo menos um tile sobre água (o restante pode ser terra).
  requiresWater?: boolean;
  requiresAdjacentWater?: boolean;
  storageCapacityM3?: number;
  allowedStorageProductIds?: readonly string[];
  dairyEfficiencyByQuarter?: readonly [number, number, number, number];
  defaultPrice?: number;
}

export const DEFAULT_WAGE = GAME_RULES.work.wage.default;
export const MAX_WAGE = GAME_RULES.work.wage.maximum;
export const DEFAULT_WAGE_PER_TECHNIQUE_RATE = 1;
export const MAX_WAGE_PER_TECHNIQUE_RATE = MAX_WAGE / MAX_WORKER_TECHNIQUE;
export const DEFAULT_WORK_HOURS = GAME_RULES.work.hours.default;
export const MIN_WORK_HOURS = GAME_RULES.work.hours.minimum;
export const MAX_WORK_HOURS = GAME_RULES.work.hours.maximum;
export const DEFAULT_RENT = GAME_RULES.work.rent.default;
export const MIN_RENT = GAME_RULES.work.rent.minimum;
export const MAX_RENT = GAME_RULES.work.rent.maximum;
export const MAX_CONSTRUCTION_WORKERS = GAME_RULES.work.maxConstructionWorkers;
export const RESIDENCE_STATS = GAME_RULES.work.residentStats;
// Raio (em tiles) em que uma obra ou fazenda procura trabalhadores.
export const WORKER_SEARCH_RADIUS = GAME_RULES.work.workerSearchRadiusTiles;

export function getRequiredConstructionWorkPoints(
  type: ResidenceType,
  buildingNumber: number,
): number {
  if (!Number.isSafeInteger(buildingNumber) || buildingNumber < 1) {
    throw new RangeError('O número da construção é inválido.');
  }
  if (
    buildingNumber === 1 &&
    (type === 'house_poor1' || SHOP_TYPES.some((shopType) => shopType === type))
  ) {
    return 1_000;
  }
  return RESIDENCES[type].workPoints;
}

export function isPlayerBuildableConstructionType(type: unknown): type is ResidenceType {
  return typeof type === 'string' && Object.prototype.hasOwnProperty.call(RESIDENCES, type);
}

export function planConstructionMaterialWithdrawals(
  stocks: readonly ConstructionMaterialStock[],
  cost: ResidenceCost,
): ConstructionMaterialWithdrawal[] | null {
  const withdrawals: ConstructionMaterialWithdrawal[] = [];
  for (const productId of ['wood', 'stone', 'iron', 'steel'] as const) {
    let remaining = cost[productId] ?? 0;
    if (!Number.isInteger(remaining) || remaining < 0) return null;
    for (const stock of stocks) {
      if (stock.productId !== productId || !Number.isInteger(stock.quantity) || stock.quantity <= 0) {
        continue;
      }
      const quantity = Math.min(remaining, stock.quantity);
      if (quantity > 0) {
        withdrawals.push({ buildingId: stock.buildingId, productId, quantity });
        remaining -= quantity;
      }
      if (remaining === 0) break;
    }
    if (remaining > 0) return null;
  }
  return withdrawals;
}

export function isWithinWorkerSearchRadius(
  building: { type: ResidenceType; x: number; y: number },
  point: { type?: ResidenceType; x: number; y: number },
): boolean {
  const { width, height } = RESIDENCES[building.type];
  const pointDefinition = point.type ? RESIDENCES[point.type] : null;
  const pointCenterX = point.x + (pointDefinition ? pointDefinition.width / 2 : 0.5);
  const pointCenterY = point.y + (pointDefinition ? pointDefinition.height / 2 : 0.5);
  const dx = pointCenterX - (building.x + width / 2);
  const dy = pointCenterY - (building.y + height / 2);
  return dx * dx + dy * dy <= WORKER_SEARCH_RADIUS * WORKER_SEARCH_RADIUS;
}

export function parseWorkSettings(
  value: unknown,
): {
  wage: number;
  workHoursPerDay: number;
  desiredWorkers: number;
  minimumWorkerTechnique: number;
  desiredWorkersByWorkPoints: boolean;
  desiredWorkPointsPerDay: number;
  maxWorkPointsEnabled: boolean;
  wageByTechnique: boolean;
  wagePerTechniqueRate: number;
} | null {
  if (typeof value !== 'object' || value === null) return null;
  const settings = value as Record<string, unknown>;
  const { wage, workHoursPerDay, desiredWorkers } = settings;
  const minimumWorkerTechnique = settings.minimumWorkerTechnique === undefined
    ? DEFAULT_MIN_WORKER_TECHNIQUE
    : settings.minimumWorkerTechnique;
  const desiredWorkersByWorkPoints = settings.desiredWorkersByWorkPoints ?? false;
  const desiredWorkPointsPerDay = settings.desiredWorkPointsPerDay ?? 0;
  const maxWorkPointsEnabled = settings.maxWorkPointsEnabled ?? false;
  const wageByTechnique = settings.wageByTechnique ?? false;
  const wagePerTechniqueRate = settings.wagePerTechniqueRate ?? DEFAULT_WAGE_PER_TECHNIQUE_RATE;
  if (
    typeof desiredWorkers !== 'number' ||
    !Number.isInteger(desiredWorkers) ||
    desiredWorkers < 0 ||
    desiredWorkers > 100000 ||
    typeof wage !== 'number' ||
    !isCurrencyAmount(wage) ||
    wage < 0 ||
    wage > MAX_WAGE ||
    typeof workHoursPerDay !== 'number' ||
    !Number.isInteger(workHoursPerDay) ||
    workHoursPerDay < MIN_WORK_HOURS ||
    workHoursPerDay > MAX_WORK_HOURS ||
    typeof minimumWorkerTechnique !== 'number' ||
    !Number.isInteger(minimumWorkerTechnique) ||
    minimumWorkerTechnique < MIN_WORKER_TECHNIQUE ||
    minimumWorkerTechnique > MAX_WORKER_TECHNIQUE ||
    typeof desiredWorkersByWorkPoints !== 'boolean' ||
    typeof desiredWorkPointsPerDay !== 'number' ||
    !Number.isSafeInteger(desiredWorkPointsPerDay) ||
    desiredWorkPointsPerDay < 0 ||
    desiredWorkPointsPerDay > MAX_WORK_POINTS_TARGET ||
    typeof maxWorkPointsEnabled !== 'boolean' ||
    typeof wageByTechnique !== 'boolean' ||
    typeof wagePerTechniqueRate !== 'number' ||
    !isCurrencyAmount(wagePerTechniqueRate) ||
    wagePerTechniqueRate < 0 ||
    wagePerTechniqueRate > MAX_WAGE_PER_TECHNIQUE_RATE
  ) {
    return null;
  }
  return {
    wage: roundCurrency(wage),
    workHoursPerDay,
    desiredWorkers,
    minimumWorkerTechnique,
    desiredWorkersByWorkPoints,
    desiredWorkPointsPerDay,
    maxWorkPointsEnabled,
    wageByTechnique,
    wagePerTechniqueRate: roundCurrency(wagePerTechniqueRate),
  };
}

export function getMaxRentForCityPopulation(population: number | null): number {
  if (population === null) return MAX_RENT;
  if (!Number.isSafeInteger(population) || population < 0) {
    throw new RangeError('A população da cidade precisa ser um inteiro não negativo.');
  }
  if (population < 1_000) return 20;
  if (population <= 2_000) return 40;
  if (population <= 6_000) return 80;
  return MAX_RENT;
}

export function capRentForCityPopulation(rent: number, population: number | null): number {
  if (!Number.isFinite(rent) || rent < 0) {
    throw new RangeError('O aluguel precisa ser um valor não negativo e finito.');
  }
  return Math.min(rent, getMaxRentForCityPopulation(population));
}

export function parseRent(value: unknown, maximumRent: number | null = MAX_RENT): number | null {
  if (typeof value !== 'object' || value === null) return null;
  const { rent } = value as Record<string, unknown>;
  if (
    !isCurrencyAmount(rent) ||
    !Number.isSafeInteger(Math.round(rent * 100)) ||
    rent < MIN_RENT ||
    (maximumRent !== null && rent > maximumRent)
  ) {
    return null;
  }
  return roundCurrency(rent);
}

export function isRentIncreaseWithinCityAverageStepLimit(
  currentRent: number,
  proposedRent: number,
  cityAverageRent: number,
): boolean {
  if (
    !isCurrencyAmount(currentRent) ||
    !isCurrencyAmount(proposedRent) ||
    !Number.isFinite(cityAverageRent) ||
    cityAverageRent < 0
  ) {
    return false;
  }
  return currentRent < cityAverageRent || proposedRent <= currentRent * 2;
}

export const RESIDENCES: Record<ResidenceType, ResidenceDefinition> = BUILDING_CONFIGS;

export type MaxWorkPointsMode = 'production' | 'warehouse';

export function getMaxWorkPointsMode(type: ResidenceType): MaxWorkPointsMode | null {
  if (type === 'warehouse' || type === 'silo') return 'warehouse';
  if (isWarehouseExtension(type)) return null;
  const kind = RESIDENCES[type].kind;
  return kind === 'workshop' ||
    kind === 'industry' ||
    kind === 'resource' ||
    kind === 'fishery'
    ? 'production'
    : null;
}

export function getSelectedOutputProductId(
  type: ResidenceType,
  selectedProductId: string | null | undefined,
): string | null {
  const definition = RESIDENCES[type];
  const products = definition.selectableOutputProducts;
  if (!products) return definition.stockProductId ?? null;
  if (selectedProductId && Object.hasOwn(products, selectedProductId)) {
    return selectedProductId;
  }
  return definition.defaultOutputProductId ?? null;
}

export function getProductionRuleForBuilding(
  type: ResidenceType,
  selectedProductId: string | null | undefined,
): ProductionRule | undefined {
  const definition = RESIDENCES[type];
  const rule = definition.production;
  if (!rule) return undefined;
  const productId = getSelectedOutputProductId(type, selectedProductId);
  const product = productId ? definition.selectableOutputProducts?.[productId] : undefined;
  return product ? { ...rule, workPointsPerUnit: product.workPointsPerUnit } : rule;
}

export function getTheoreticalResidenceProductionUnits(
  type: ResidenceType,
  selectedProductId: string | null | undefined,
  workPoints: number,
): number {
  const definition = RESIDENCES[type];
  const rule = getProductionRuleForBuilding(type, selectedProductId);
  if (
    definition.kind !== 'residence' ||
    !definition.fixedResidentWorkers ||
    !rule ||
    !Number.isFinite(workPoints) ||
    workPoints < 0 ||
    !Number.isFinite(rule.workPointsPerUnit) ||
    rule.workPointsPerUnit <= 0
  ) {
    throw new RangeError('A produção teórica da residência é inválida.');
  }
  return workPoints / rule.workPointsPerUnit;
}

export function getRuralResidenceProductionUnitPrice(
  productId: string,
  lowestWarehousePurchasePrice: number | null,
  cityAverageWage: number,
): number {
  if (
    (lowestWarehousePurchasePrice !== null &&
      (!Number.isFinite(lowestWarehousePurchasePrice) || lowestWarehousePurchasePrice < 0)) ||
    !Number.isFinite(cityAverageWage) ||
    cityAverageWage < 0
  ) {
    throw new RangeError('O preço ou o salário médio da residência rural é inválido.');
  }

  let wageMultiplier: number;
  switch (productId) {
    case 'wood':
      wageMultiplier = 100;
      break;
    case 'stone':
      wageMultiplier = 300;
      break;
    case 'tools':
      wageMultiplier = 5.2;
      break;
    case 'charcoal':
      wageMultiplier = 25;
      break;
    default:
      throw new RangeError(`Produto sem preço-base rural: ${productId}`);
  }
  const basePrice = roundCurrency((wageMultiplier * cityAverageWage) / 10);
  const maximumPrice = roundCurrency((wageMultiplier * 3 * cityAverageWage) / 10);
  return Math.min(lowestWarehousePurchasePrice ?? basePrice, maximumPrice);
}

export function getResidenceProductionDailyPerCapitaIncome(
  produced: number,
  averageMarketPrice: number | null,
  cityAverageIncome: number | null,
  occupants: number,
): number {
  if (
    !Number.isFinite(produced) ||
    produced < 0 ||
    (averageMarketPrice !== null &&
      (!Number.isFinite(averageMarketPrice) || averageMarketPrice < 0)) ||
    (cityAverageIncome !== null &&
      (!Number.isFinite(cityAverageIncome) || cityAverageIncome < 0)) ||
    !Number.isInteger(occupants) ||
    occupants < 0
  ) {
    throw new RangeError('A produção ou a renda da residência é inválida.');
  }
  if (occupants === 0 || produced === 0) return 0;
  const productPrice = averageMarketPrice ??
    (cityAverageIncome && cityAverageIncome > 0 ? cityAverageIncome / 2 : 5);
  return roundCurrency((produced * productPrice * 0.3) / occupants);
}

export function parseOutputProductSelection(type: ResidenceType, value: unknown): string | null {
  const products = RESIDENCES[type].selectableOutputProducts;
  if (!products || typeof value !== 'object' || value === null) return null;
  const { productId } = value as Record<string, unknown>;
  return typeof productId === 'string' && Object.hasOwn(products, productId) ? productId : null;
}

const CONSTRUCTION_MENU_ORDER: Partial<Record<ConstructionCategory, readonly ResidenceType[]>> = {
  residencias: [
    'house_poor1',
    'house_poor2',
    'house_poor3',
    'house_middle',
    'house_middle2',
    'house_middle3',
    'house_high',
    'house_high2',
    'house_high3',
    'chacara',
    'casa_rural',
    'carvoaria_rural',
    'ferramentaria_rural',
  ],
  artesanais: [
    'fishery',
    'toolmaker',
    'charcoal_works',
    'sugar_mill',
    'bread_factory',
    'cheese_factory',
    'artist_workshop',
    'jeweler_workshop',
    'craftsman_workshop',
  ],
  comerciais: [
    'shop_rice',
    'shop_wheat',
    'shop_barley',
    'shop_potato',
    'shop_corn',
    'shop_fish',
    'shop_milk',
    'shop_butcher',
    'shop_sugar',
    'shop_spices',
    'shop_vegetables',
    'shop_salt',
    'shop_bread',
    'shop_cheese',
    'shop_fruit',
    'shop_chocolate',
    'shop_clothing',
    'shop_furniture',
    'shop_utilities',
    'shop_glass',
    'shop_olive_oil',
    'shop_tobacco',
    'shop_alcohol',
    'shop_wine',
    'shop_tincture',
    'shop_carpet',
    'shop_porcelain',
    'shop_artwork',
    'shop_jewelry',
    'shop_rarities',
  ],
  fazendas: [
    'farm_rice',
    'farm_wheat',
    'farm_barley',
    'farm_potato',
    'farm_corn',
    'farm_dairy',
    'farm_cattle',
    'farm_cane',
    'farm_vegetables',
    'farm_spices',
    'farm_cocoa',
    'farm_fruit',
    'farm_sheep',
    'farm_cotton',
    'farm_olive',
    'farm_tobacco',
    'farm_grape',
  ],
  industrias: [
    'warehouse',
    'silo',
    'galpao',
    'flour_mill',
    'chocolate_factory',
    'steelworks',
    'thread_factory',
    'textile_factory',
    'furniture_factory',
    'utilities_factory',
    'glass_factory',
    'tincture_factory',
    'carpet_factory',
    'porcelain_factory',
    'olive_oil_factory',
    'tobacco_factory',
    'alcohol_distillery',
    'wine_factory',
  ],
  prefeitura: ['school_i', 'school_ii', 'school_iii', 'school_iv'],
};

export function getConstructionMenuDefinitions(
  category: ConstructionCategory,
): ResidenceDefinition[] {
  const orderedTypes = CONSTRUCTION_MENU_ORDER[category];
  const definitions = Object.values(RESIDENCES).filter(
    (residence) => KIND_CATEGORY[residence.kind] === category,
  );
  if (!orderedTypes) return definitions;
  const orderedSet = new Set(orderedTypes);
  return [
    ...orderedTypes.map((type) => RESIDENCES[type]),
    ...definitions.filter((residence) => !orderedSet.has(residence.type)),
  ];
}

export function parseInputProductSelection(type: ResidenceType, value: unknown): string | null {
  const selectableProducts = RESIDENCES[type].selectableInputProductIds;
  if (!selectableProducts || typeof value !== 'object' || value === null) return null;
  const { productId } = value as Record<string, unknown>;
  return typeof productId === 'string' && selectableProducts.includes(productId) ? productId : null;
}

export const UNDER_CONSTRUCTION_ASSET = '/buildings/em_construcao.jxl';

export interface ResidentialBuilding {
  id: string;
  ownerName?: string;
  isOwnedByCurrentUser?: boolean;
  type: ResidenceType;
  active?: boolean;
  roadConnected?: boolean;
  buildingNumber?: number;
  x: number;
  y: number;
  cityId: string;
  status: ResidentialBuildingStatus;
  startedAt: string;
  completedAt: string | null;
  wage: number;
  wageByTechnique: boolean;
  wagePerTechniqueRate: number;
  workHoursPerDay: number;
  minimumWorkerTechnique: number;
  rent: number;
  occupants: number;
  wellbeing: number;
  desiredWorkers: number;
  fixedDesiredWorkers: number;
  desiredWorkersByWorkPoints: boolean;
  desiredWorkPointsPerDay: number;
  maxWorkPointsEnabled: boolean;
  maxWorkPointsTarget: number;
  workPointsDone: number;
  price: number;
  dynamicPriceEnabled?: boolean;
  dynamicAvailabilityEnabled?: boolean;
  stock: number;
  stockLevels: StockLevels;
  warehouseIds: string[];
  // Ferramentas em estoque e penalidade de eficiência (0–90, em %) para construções que as usam.
  toolStock: number;
  woodStock: number;
  ironStock: number;
  charcoalStock: number;
  sugarcaneStock: number;
  inputStocks: Record<string, number>;
  selectedInputProductId: string | null;
  selectedOutputProductId?: string | null;
  efficiencyPenalty: number;
  farmAutomation: FarmAutomationSettings;
  // Plantio/ciclo das fazendas agrícolas; null quando não há plantio.
  crop: Crop | null;
  // Funcionários empregados na construção ou, em residências, moradores empregados.
  employed: number;
  averageIncome: number;
  averageWorkerTechnique: number | null;
  schoolClassSize?: number;
  schoolMinimumStudentQualification?: number;
  schoolMinimumTeacherQualification?: number;
  schoolCycleActive?: boolean;
  galpaoCollectActive?: boolean;
  galpaoEqualizationActive?: boolean;
}

export interface ResidentialBuildingSummary {
  dataLevel: 'summary';
  id: string;
  ownerName: string;
  isOwnedByCurrentUser: boolean;
  type: ResidenceType;
  active?: boolean;
  roadConnected?: boolean;
  buildingNumber: number;
  x: number;
  y: number;
  cityId: string;
  status: ResidentialBuildingStatus;
  startedAt: string;
  completedAt: string | null;
}

export type WorldBuilding = ResidentialBuilding | ResidentialBuildingSummary;

export function isResidentialBuildingSummary(
  building: WorldBuilding,
): building is ResidentialBuildingSummary {
  return 'dataLevel' in building && building.dataLevel === 'summary';
}

const ROMAN_NUMERALS: readonly [number, string][] = [
  [1000, 'M'],
  [900, 'CM'],
  [500, 'D'],
  [400, 'CD'],
  [100, 'C'],
  [90, 'XC'],
  [50, 'L'],
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
];

export function toRomanNumeral(value: number): string {
  if (!Number.isInteger(value) || value < 1) {
    throw new RangeError('O número da construção precisa ser um inteiro positivo.');
  }
  let remaining = value;
  let numeral = '';
  for (const [amount, symbol] of ROMAN_NUMERALS) {
    while (remaining >= amount) {
      numeral += symbol;
      remaining -= amount;
    }
  }
  return numeral;
}

export function getResidentialBuildingName(type: ResidenceType, buildingNumber = 1): string {
  return `${RESIDENCES[type].name} ${toRomanNumeral(buildingNumber)}`;
}

export type ResidencePlacementError =
  | 'invalid_residence'
  | 'map_bounds'
  | 'outside_municipality'
  | 'outside_urban_zone'
  | 'outside_rural_zone'
  | 'warehouse_required'
  | 'water'
  | 'not_on_water'
  | 'not_adjacent_to_water'
  | 'warehouse_out_of_range'
  | 'building_overlap'
  | 'road_overlap'
  | 'not_adjacent_to_road';

export function getResidenceDefinition(type: string): ResidenceDefinition | null {
  return Object.prototype.hasOwnProperty.call(RESIDENCES, type) ? RESIDENCES[type as ResidenceType] : null;
}

const PRODUCTION_HISTORY_KINDS: readonly BuildingKind[] = [
  'farm',
  'resource',
  'fishery',
  'workshop',
  'industry',
];

export function supportsProductionHistory(type: string): boolean {
  const definition = getResidenceDefinition(type);
  return Boolean(
    definition &&
      (PRODUCTION_HISTORY_KINDS.includes(definition.kind) ||
        definition.selectableOutputProducts ||
        (definition.production && definition.stockProductId)),
  );
}

export function hasProductiveBuildingMapAlert(
  building: Pick<
    ResidentialBuilding,
    'type' | 'status' | 'efficiencyPenalty' | 'stock' | 'stockLevels' | 'selectedOutputProductId'
  >,
): boolean {
  if (building.status !== 'completed' || !supportsProductionHistory(building.type)) {
    return false;
  }
  if (building.efficiencyPenalty > 70) return true;

  const definition = getResidenceDefinition(building.type);
  if (!definition) return false;
  const stockCapacity = getStockCapacity(
    definition,
    'stock',
    building.stockLevels,
    building.selectedOutputProductId,
  );
  return stockCapacity > 0 && building.stock >= stockCapacity;
}

export function isStorageBuilding(type: string): boolean {
  return getResidenceDefinition(type)?.kind === 'warehouse';
}

export function isWarehouseExtension(type: string): boolean {
  const definition = getResidenceDefinition(type);
  return Boolean(
    definition?.kind === 'industry' &&
      definition.storageCapacityM3 &&
      definition.allowedStorageProductIds?.length,
  );
}

export function canStoreProduct(type: string, productId: string): boolean {
  const allowedProductIds = getResidenceDefinition(type)?.allowedStorageProductIds;
  return !allowedProductIds || allowedProductIds.includes(productId);
}

export function isTileInResidenceFootprint(
  building: Pick<ResidentialBuilding, 'type' | 'x' | 'y'>,
  position: { x: number; y: number },
): boolean {
  const definition = RESIDENCES[building.type];
  return (
    position.x >= building.x &&
    position.x < building.x + definition.width &&
    position.y >= building.y &&
    position.y < building.y + definition.height
  );
}

export function getResidencePlacementError(
  type: ResidenceType,
  position: { x: number; y: number },
  cities: CityAssembly[],
  buildings: Pick<ResidentialBuilding, 'type' | 'x' | 'y'>[],
  roads: Pick<RoadTile, 'x' | 'y'>[],
  isLandAt: (x: number, y: number) => boolean,
  map: { width: number; height: number },
): ResidencePlacementError | null {
  const definition = RESIDENCES[type];
  const maxX = position.x + definition.width - 1;
  const maxY = position.y + definition.height - 1;
  if (
    !Number.isInteger(position.x) ||
    !Number.isInteger(position.y) ||
    position.x < 0 ||
    position.y < 0 ||
    maxX >= map.width ||
    maxY >= map.height
  ) {
    return 'map_bounds';
  }

  const city = cities.find(
    (candidate) =>
      position.x >= candidate.centerX - MUNICIPAL_AREA_RADIUS &&
      position.y >= candidate.centerY - MUNICIPAL_AREA_RADIUS &&
      maxX <= candidate.centerX + MUNICIPAL_AREA_RADIUS &&
      maxY <= candidate.centerY + MUNICIPAL_AREA_RADIUS,
  );
  if (!city) return 'outside_municipality';

  const footprint = {
    minX: position.x,
    minY: position.y,
    maxX,
    maxY,
  };
  if (!isFootprintInCityZone([footprint], city.zones, definition.requiredZone)) {
    return definition.requiredZone === 'urban' ? 'outside_urban_zone' : 'outside_rural_zone';
  }

  const roadKeys = new Set(roads.map((road) => `${road.x},${road.y}`));
  let adjacentToRoad = false;
  let hasWater = false;
  let adjacentToWater = false;
  const mapDirections = [
    { x: -1, y: 0 },
    { x: 1, y: 0 },
    { x: 0, y: -1 },
    { x: 0, y: 1 },
  ];
  for (let y = position.y; y <= maxY; y += 1) {
    for (let x = position.x; x <= maxX; x += 1) {
      if (!isLandAt(x, y)) {
        if (!definition.requiresWater) return 'water';
        hasWater = true;
      }

      const assemblyOffset = Math.floor(ASSEMBLY_SIZE / 2);
      if (
        cities.some(
          (existingCity) =>
            x >= existingCity.centerX - assemblyOffset &&
            x <= existingCity.centerX + assemblyOffset &&
            y >= existingCity.centerY - assemblyOffset &&
            y <= existingCity.centerY + assemblyOffset,
        )
      ) {
        return 'building_overlap';
      }

      if (roadKeys.has(`${x},${y}`)) return 'road_overlap';
      if (
        roadKeys.has(`${x - 1},${y}`) ||
        roadKeys.has(`${x + 1},${y}`) ||
        roadKeys.has(`${x},${y - 1}`) ||
        roadKeys.has(`${x},${y + 1}`)
      ) {
        adjacentToRoad = true;
      }
      if (definition.requiresAdjacentWater) {
        adjacentToWater ||= mapDirections.some(({ x: dx, y: dy }) => {
          const waterX = x + dx;
          const waterY = y + dy;
          return (
            waterX >= 0 &&
            waterY >= 0 &&
            waterX < map.width &&
            waterY < map.height &&
            !isLandAt(waterX, waterY)
          );
        });
      }
    }
  }

  if (definition.requiresAdjacentWater && !adjacentToWater) return 'not_adjacent_to_water';

  for (const building of buildings) {
    const existing = RESIDENCES[building.type];
    if (
      position.x <= building.x + existing.width - 1 &&
      maxX >= building.x &&
      position.y <= building.y + existing.height - 1 &&
      maxY >= building.y
    ) {
      return 'building_overlap';
    }
  }

  if (definition.requiresWater && !hasWater) return 'not_on_water';
  return adjacentToRoad || !definition.requiresRoad ? null : 'not_adjacent_to_road';
}
