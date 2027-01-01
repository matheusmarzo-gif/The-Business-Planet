import { PRODUCTS } from './product.js';
import {
  canStoreProduct,
  getSelectedOutputProductId,
  isWarehouseExtension,
  isStorageBuilding,
  getResidenceDefinition,
  RESIDENCES,
  type ResidenceCost,
  type ResidenceType,
} from './residence.js';
import { getStockCapacity, type StockLevels } from './stockCapacity.js';
import { GAME_RULES } from '../generated/gameConfig.js';

export const TRANSPORT_WORK_POINTS_PER_M3 = GAME_RULES.transport.workPointsPerCubicMeter;
export const TRANSPORT_WORK_POINTS_PER_KG = GAME_RULES.transport.workPointsPerKilogram;
export const LINK_RADIUS = GAME_RULES.transport.linkRadiusTiles;

export type TransferDirection = 'in' | 'out';

export interface Transfer {
  buildingId: string;
  productId: string;
  quantity: number;
  // 'out': construção → armazém; 'in': armazém → construção.
  direction: TransferDirection;
}

export function getTransferEndpoints(
  warehouseId: string,
  buildingId: string,
  direction: TransferDirection,
  sourceExtensionId?: string,
): { sourceId: string; destinationId: string } {
  if (sourceExtensionId) {
    return { sourceId: sourceExtensionId, destinationId: buildingId };
  }
  return direction === 'out'
    ? { sourceId: buildingId, destinationId: warehouseId }
    : { sourceId: warehouseId, destinationId: buildingId };
}

export interface LogisticsLink {
  buildingId: string;
  type: ResidenceType;
  stock: number;
  galpaoCollectActive?: boolean;
  galpaoEqualizationActive?: boolean;
  toolStock?: number;
  woodStock?: number;
  ironStock?: number;
  charcoalStock?: number;
  sugarcaneStock?: number;
  inputStocks?: Readonly<Record<string, number>>;
  stockLevels?: StockLevels;
  selectedInputProductId?: string | null;
  selectedOutputProductId?: string | null;
}

export function getLogisticsLinkProductStock(
  building: LogisticsLink,
  productId: string,
): number {
  const definition = getResidenceDefinition(building.type);
  if (isWarehouseExtension(building.type)) {
    return building.inputStocks?.[productId] ?? 0;
  }
  if (
    definition?.inputCapacities?.[productId] !== undefined &&
    (!definition.selectableInputProductIds ||
      building.selectedInputProductId === productId)
  ) {
    return building.inputStocks?.[productId] ?? 0;
  }
  if (productId === 'tools' && (definition?.toolCapacity ?? 0) > 0) {
    return building.toolStock ?? 0;
  }
  if (productId === 'wood' && (definition?.woodCapacity ?? 0) > 0) {
    return building.woodStock ?? 0;
  }
  if (productId === 'iron' && (definition?.ironCapacity ?? 0) > 0) {
    return building.ironStock ?? 0;
  }
  if (productId === 'charcoal' && (definition?.charcoalCapacity ?? 0) > 0) {
    return building.charcoalStock ?? 0;
  }
  if (productId === 'sugarcane' && (definition?.sugarcaneCapacity ?? 0) > 0) {
    return building.sugarcaneStock ?? 0;
  }
  return building.stock;
}

export function applyTransferToLinkedBuilding(
  building: LogisticsLink,
  transfer: Transfer,
): void {
  const definition = getResidenceDefinition(building.type);
  const delta = transfer.direction === 'out' ? -transfer.quantity : transfer.quantity;
  const isConfiguredInput =
    definition?.inputCapacities?.[transfer.productId] !== undefined &&
    (!definition.selectableInputProductIds ||
      building.selectedInputProductId === transfer.productId);
  const isWarehouseExtensionInput =
    isWarehouseExtension(building.type) &&
    definition?.allowedStorageProductIds?.includes(transfer.productId) === true;
  if (isWarehouseExtensionInput) {
    building.inputStocks = {
      ...building.inputStocks,
      [transfer.productId]:
        (building.inputStocks?.[transfer.productId] ?? 0) + delta,
    };
  } else if (transfer.direction === 'out') {
    building.stock += delta;
  } else if (definition?.kind === 'shop') {
    building.stock += delta;
  } else if (isConfiguredInput) {
    building.inputStocks = {
      ...building.inputStocks,
      [transfer.productId]:
        (building.inputStocks?.[transfer.productId] ?? 0) + delta,
    };
  } else if (transfer.productId === 'tools') {
    building.toolStock = (building.toolStock ?? 0) + delta;
  } else if (transfer.productId === 'wood') {
    building.woodStock = (building.woodStock ?? 0) + delta;
  } else if (transfer.productId === 'iron') {
    building.ironStock = (building.ironStock ?? 0) + delta;
  } else if (transfer.productId === 'charcoal') {
    building.charcoalStock = (building.charcoalStock ?? 0) + delta;
  } else if (transfer.productId === 'sugarcane') {
    building.sugarcaneStock = (building.sugarcaneStock ?? 0) + delta;
  }
}

export type InputProduct = 'tools' | 'wood' | 'iron' | 'charcoal' | 'sugarcane';

export interface WarehouseLogistics {
  stock: Map<string, number>;
  minimumStock: Map<string, number>;
  maximumStock: Map<string, number | null>;
  capacityM3: number;
  workPoints: number;
  allowedProductIds?: readonly string[];
}

export interface WarehouseEqualizationState {
  id: string;
  ownerId: string;
  type: ResidenceType;
  x: number;
  y: number;
  enabled: boolean;
  active?: boolean;
  capacityM3: number;
  workPoints: number;
  workPointsOwnerId?: string;
  stock: Map<string, number>;
  minimumStock: Map<string, number>;
  maximumStock: Map<string, number | null>;
}

export interface WarehouseEqualizationTransfer {
  sourceId: string;
  destinationId: string;
  productId: string;
  wanted: number;
  quantity: number;
  workPoints: number;
  workPointsOwnerId: string;
  reason: TransferBlockReason | null;
}

export interface TransferPlanOptions {
  collectProduction?: boolean;
  supplyDemand?: boolean;
}

export interface WarehouseStockDelta {
  warehouseId: string;
  productId: string;
  quantity: number;
}

export interface WarehouseExtensionStock {
  buildingId: string;
  type: ResidenceType;
  x: number;
  y: number;
  stock: Map<string, number>;
}

export interface WarehouseExtensionWithdrawal {
  buildingId: string;
  quantity: number;
}

export function planWarehouseStockWithdrawal(
  warehouseStock: number,
  extensionStocks: readonly { buildingId: string; quantity: number }[],
  quantity: number,
): { warehouseQuantity: number; extensionWithdrawals: WarehouseExtensionWithdrawal[] } {
  if (
    !Number.isInteger(warehouseStock) ||
    warehouseStock < 0 ||
    !Number.isInteger(quantity) ||
    quantity <= 0 ||
    extensionStocks.some((source) => !Number.isInteger(source.quantity) || source.quantity < 0)
  ) {
    throw new RangeError('O estoque e a quantidade de retirada precisam ser inteiros não negativos.');
  }
  const totalStock =
    warehouseStock + extensionStocks.reduce((total, source) => total + source.quantity, 0);
  if (quantity > totalStock) {
    throw new RangeError('A quantidade solicitada excede o estoque disponível.');
  }
  const warehouseQuantity = Math.min(warehouseStock, quantity);
  let remaining = quantity - warehouseQuantity;
  const extensionWithdrawals: WarehouseExtensionWithdrawal[] = [];
  for (const source of [...extensionStocks].sort((a, b) => a.buildingId.localeCompare(b.buildingId))) {
    const withdrawn = Math.min(source.quantity, remaining);
    if (withdrawn > 0) extensionWithdrawals.push({ buildingId: source.buildingId, quantity: withdrawn });
    remaining -= withdrawn;
    if (remaining === 0) break;
  }
  return { warehouseQuantity, extensionWithdrawals };
}

export function applyWarehouseStockDelta(
  warehouseId: string,
  productId: string,
  quantity: number,
  workingStock: Map<string, number>,
  deltas: Map<string, number>,
): void {
  const nextStock = (workingStock.get(productId) ?? 0) + quantity;
  if (nextStock < 0) {
    throw new Error(`Estoque insuficiente no armazém ${warehouseId} para ${productId}.`);
  }
  workingStock.set(productId, nextStock);
  deltas.set(productId, (deltas.get(productId) ?? 0) + quantity);
}

export function planWarehouseStockWrites(
  deltas: readonly WarehouseStockDelta[],
  existingProductsByWarehouse: ReadonlyMap<string, ReadonlySet<string>>,
): { updates: WarehouseStockDelta[]; inserts: WarehouseStockDelta[] } {
  const updates: WarehouseStockDelta[] = [];
  const inserts: WarehouseStockDelta[] = [];
  for (const delta of deltas) {
    const existingProducts = existingProductsByWarehouse.get(delta.warehouseId);
    if (!existingProducts) {
      throw new Error(`O armazém ${delta.warehouseId} não foi encontrado no inventário.`);
    }
    if (existingProducts.has(delta.productId)) {
      updates.push(delta);
    } else if (delta.quantity > 0) {
      inserts.push(delta);
    } else {
      throw new Error(
        `Não é possível retirar ${delta.productId} do armazém ${delta.warehouseId} sem uma linha de estoque existente.`,
      );
    }
  }
  return { updates, inserts };
}

export function getTransportDemand(productId: string, quantity: number): number {
  const product = PRODUCTS.find((item) => item.id === productId);
  if (!product) return Infinity;
  return (
    quantity *
    (TRANSPORT_WORK_POINTS_PER_M3 * product.volumeM3 + TRANSPORT_WORK_POINTS_PER_KG * product.weightKg)
  );
}

export function getMaxManualTransferQuantity(input: {
  productId: string;
  sourceStock: number;
  sourceMinimumStock: number;
  destinationFreeCapacity: number;
  availableWorkPoints: number;
}): number {
  const product = PRODUCTS.find((item) => item.id === input.productId);
  if (!product || product.volumeM3 <= 0 || product.weightKg < 0) return 0;
  const unitDemand = getTransportDemand(input.productId, 1);
  return Math.max(
    0,
    Math.floor(
      Math.min(
        input.sourceStock - input.sourceMinimumStock,
        input.destinationFreeCapacity,
        input.availableWorkPoints / unitDemand,
      ) + 1e-9,
    ),
  );
}

export function parseWarehouseLink(
  value: unknown,
): { warehouseId: string | null; linked: boolean } | null {
  if (typeof value !== 'object' || value === null) return null;
  const { warehouseId, linked } = value as Record<string, unknown>;
  if (warehouseId === null) {
    return linked === undefined || linked === false ? { warehouseId: null, linked: false } : null;
  }
  if (
    typeof warehouseId !== 'string' ||
    (linked !== undefined && typeof linked !== 'boolean')
  ) {
    return null;
  }
  return { warehouseId, linked: linked !== false };
}

export function canLinkToWarehouse(type: string): boolean {
  const definition = getResidenceDefinition(type);
  const kind = definition?.kind;
  return (
    Boolean(definition?.selectableOutputProducts) ||
    Boolean(definition?.production && definition.stockProductId) ||
    kind === 'farm' ||
    kind === 'shop' ||
    kind === 'fishery' ||
    kind === 'resource' ||
    kind === 'workshop' ||
    kind === 'industry'
  );
}

function getActiveInputProductIds(
  definition: NonNullable<ReturnType<typeof getResidenceDefinition>>,
  selectedInputProductId?: string | null,
): string[] {
  if (isWarehouseExtension(definition.type)) {
    return [...(definition.allowedStorageProductIds ?? [])];
  }
  const selectable = definition.selectableInputProductIds;
  if (selectable) {
    return selectedInputProductId && selectable.includes(selectedInputProductId)
      ? [selectedInputProductId]
      : [];
  }
  return Object.keys(definition.inputCapacities ?? {});
}

export function isWithinLinkRadius(
  building: { type: ResidenceType; x: number; y: number },
  warehouse: { type: ResidenceType; x: number; y: number },
): boolean {
  return getBuildingDistance(building, warehouse) <= LINK_RADIUS;
}

export function getBuildingDistance(
  first: { type: ResidenceType; x: number; y: number },
  second: { type: ResidenceType; x: number; y: number },
): number {
  const a = getResidenceDefinition(first.type);
  const b = getResidenceDefinition(second.type);
  if (!a || !b) throw new RangeError('Tipo de construção inválido ao calcular a distância logística.');
  const dx = first.x + a.width / 2 - (second.x + b.width / 2);
  const dy = first.y + a.height / 2 - (second.y + b.height / 2);
  return Math.hypot(dx, dy);
}

export function planWarehouseEqualization(
  warehouses: readonly WarehouseEqualizationState[],
): WarehouseEqualizationTransfer[] {
  const states = warehouses.map((warehouse) => {
    if (
      (!isStorageBuilding(warehouse.type) && !isWarehouseExtension(warehouse.type)) ||
      !Number.isFinite(warehouse.capacityM3) ||
      warehouse.capacityM3 < 0 ||
      !Number.isFinite(warehouse.workPoints) ||
      warehouse.workPoints < 0 ||
      (warehouse.active !== undefined && typeof warehouse.active !== 'boolean') ||
      (warehouse.workPointsOwnerId !== undefined &&
        (typeof warehouse.workPointsOwnerId !== 'string' ||
          warehouse.workPointsOwnerId.length === 0))
    ) {
      throw new RangeError(`Os recursos do armazém ${warehouse.id} são inválidos.`);
    }
    let usedM3 = 0;
    for (const [productId, quantity] of warehouse.stock) {
      const product = PRODUCTS.find((entry) => entry.id === productId);
      if (!product || !Number.isSafeInteger(quantity) || quantity < 0) {
        throw new RangeError(`O estoque de ${productId} em ${warehouse.id} é inválido.`);
      }
      usedM3 += quantity * product.volumeM3;
    }
    return {
      ...warehouse,
      stock: new Map(warehouse.stock),
      workPoints: warehouse.workPoints,
      usedM3,
    };
  });
  const remainingWorkPoints = new Map<string, number>();
  for (const warehouse of states) {
    const ownerId = warehouse.workPointsOwnerId ?? warehouse.id;
    remainingWorkPoints.set(
      ownerId,
      Math.min(
        remainingWorkPoints.get(ownerId) ?? Number.POSITIVE_INFINITY,
        warehouse.workPoints,
      ),
    );
  }
  const transfers: WarehouseEqualizationTransfer[] = [];
  const centers = states
    .filter((warehouse) => warehouse.enabled && warehouse.active !== false)
    .sort((a, b) => a.id.localeCompare(b.id));

  for (const center of centers) {
    const group = states
      .filter(
        (warehouse) =>
          warehouse.type === center.type &&
          warehouse.ownerId === center.ownerId &&
          isWithinLinkRadius(warehouse, center),
      )
      .sort((a, b) => a.id.localeCompare(b.id));
    if (group.length < 2) continue;

    for (const product of PRODUCTS) {
      const participants = group.filter((warehouse) =>
        canStoreProduct(warehouse.type, product.id),
      );
      if (participants.length < 2) continue;
      const desiredExcess = (warehouse: (typeof participants)[number]): number => {
        if (warehouse.active === false) return 0;
        const maximumStock = warehouse.maximumStock.get(product.id);
        return maximumStock === null || maximumStock === undefined
          ? 0
          : Math.max(0, (warehouse.stock.get(product.id) ?? 0) - maximumStock);
      };

      while (true) {
        const donors = participants
          .filter(
            (warehouse) =>
              (warehouse.stock.get(product.id) ?? 0) >
                (warehouse.active === false
                  ? 0
                  : warehouse.minimumStock.get(product.id) ?? 0),
          )
          .sort(
            (a, b) =>
              desiredExcess(b) - desiredExcess(a) ||
              (b.stock.get(product.id) ?? 0) - (a.stock.get(product.id) ?? 0) ||
              a.id.localeCompare(b.id),
          );
        let plannedTransfer: WarehouseEqualizationTransfer | undefined;

        for (const donor of donors) {
          const donorStock = donor.stock.get(product.id) ?? 0;
          const recipients = participants
            .filter(
              (warehouse) =>
                warehouse.id !== donor.id &&
                warehouse.active !== false &&
                (warehouse.stock.get(product.id) ?? 0) <
                  (warehouse.maximumStock.get(product.id) ?? Number.POSITIVE_INFINITY) &&
                isWithinLinkRadius(donor, warehouse),
            )
            .sort(
              (a, b) =>
                (a.stock.get(product.id) ?? 0) -
                  (b.stock.get(product.id) ?? 0) ||
                a.id.localeCompare(b.id),
            );

          for (const recipient of recipients) {
            const recipientStock = recipient.stock.get(product.id) ?? 0;
            const excess = desiredExcess(donor);
            const wanted =
              donor.active === false
                ? donorStock
                : excess > 0
                  ? excess
                  : Math.floor((donorStock - recipientStock) / 2);
            if (wanted <= 0) continue;
            const unitDemand = getTransportDemand(product.id, 1);
            const sourceAvailable = Math.max(
              0,
              donorStock -
                (donor.active === false
                  ? 0
                  : donor.minimumStock.get(product.id) ?? 0),
            );
            const workPointsOwnerId =
              (donor.active === false ? recipient : donor).workPointsOwnerId ??
              (donor.active === false ? recipient : donor).id;
            const availableWorkPoints =
              remainingWorkPoints.get(workPointsOwnerId) ?? 0;
            const desiredCapacity = Math.max(
              0,
              (recipient.maximumStock.get(product.id) ?? Number.POSITIVE_INFINITY) -
                recipientStock,
            );
            const physicalCapacity = Math.max(
              0,
              Math.floor(
                (recipient.capacityM3 - recipient.usedM3) /
                  product.volumeM3 +
                  1e-9,
              ),
            );
            const workPointCapacity = Math.floor(availableWorkPoints / unitDemand + 1e-9);
            const quantity = Math.min(
              wanted,
              sourceAvailable,
              desiredCapacity,
              physicalCapacity,
              workPointCapacity,
            );
            if (quantity <= 0) continue;

            const limits: [number, TransferBlockReason][] = [
              [sourceAvailable, 'insufficient_stock'],
              [desiredCapacity, 'desired_reached'],
              [physicalCapacity, 'no_space'],
              [workPointCapacity, 'no_work_points'],
            ];
            const limitingReason = limits
              .filter(([limit]) => limit < wanted)
              .sort(([a], [b]) => a - b)[0]?.[1] ?? null;
            donor.stock.set(product.id, donorStock - quantity);
            recipient.stock.set(product.id, recipientStock + quantity);
            donor.usedM3 -= quantity * product.volumeM3;
            recipient.usedM3 += quantity * product.volumeM3;
            const workPoints = getTransportDemand(product.id, quantity);
            remainingWorkPoints.set(
              workPointsOwnerId,
              availableWorkPoints - workPoints,
            );
            plannedTransfer = {
              sourceId: donor.id,
              destinationId: recipient.id,
              productId: product.id,
              wanted,
              quantity,
              workPoints,
              workPointsOwnerId,
              reason: quantity < wanted ? limitingReason : null,
            };
            transfers.push(plannedTransfer);
            break;
          }
          if (plannedTransfer) break;
        }
        if (!plannedTransfer) break;
      }
    }
  }

  return transfers;
}

export interface ConstructionMaterialRefundStorage {
  buildingId: string;
  type: ResidenceType;
  capacityM3: number;
  stock: Readonly<Record<string, number>>;
  maximumStock: Readonly<Record<string, number | null>>;
}

export interface ConstructionMaterialRefund {
  buildingId: string;
  productId: 'wood' | 'stone' | 'iron' | 'steel';
  quantity: number;
}

export function planConstructionMaterialRefunds(
  cost: ResidenceCost,
  storages: readonly ConstructionMaterialRefundStorage[],
): ConstructionMaterialRefund[] {
  const productIds = ['wood', 'stone', 'iron', 'steel'] as const;
  const remainingByProduct = new Map<(typeof productIds)[number], number>();
  for (const productId of productIds) {
    const materialCost = cost[productId] ?? 0;
    if (!Number.isSafeInteger(materialCost) || materialCost < 0) {
      throw new RangeError(`O custo de ${productId} para demolição é inválido.`);
    }
    remainingByProduct.set(productId, Math.floor(materialCost / 2));
  }

  const storageStates = storages.map((storage) => {
    if (
      (!isStorageBuilding(storage.type) && !isWarehouseExtension(storage.type)) ||
      !Number.isFinite(storage.capacityM3) ||
      storage.capacityM3 < 0
    ) {
      throw new RangeError(`A capacidade do estoque ${storage.buildingId} é inválida.`);
    }
    const stock = new Map<string, number>();
    let usedM3 = 0;
    for (const [productId, quantity] of Object.entries(storage.stock)) {
      if (!Number.isSafeInteger(quantity) || quantity < 0) {
        throw new RangeError(`O estoque de ${productId} em ${storage.buildingId} é inválido.`);
      }
      const product = PRODUCTS.find((entry) => entry.id === productId);
      if (!product) {
        throw new RangeError(`Produto desconhecido no estoque ${storage.buildingId}: ${productId}.`);
      }
      stock.set(productId, quantity);
      usedM3 += quantity * product.volumeM3;
    }
    for (const [productId, maximum] of Object.entries(storage.maximumStock)) {
      if (maximum !== null && (!Number.isSafeInteger(maximum) || maximum < 0)) {
        throw new RangeError(`O limite de ${productId} em ${storage.buildingId} é inválido.`);
      }
    }
    return { ...storage, stock, usedM3 };
  });

  const refunds: ConstructionMaterialRefund[] = [];
  for (const productId of productIds) {
    let remaining = remainingByProduct.get(productId) ?? 0;
    if (remaining === 0) continue;
    const product = PRODUCTS.find((entry) => entry.id === productId);
    if (!product || product.volumeM3 <= 0) {
      throw new RangeError(`O volume de ${productId} não é válido para o reembolso.`);
    }
    for (const storage of storageStates) {
      if (!canStoreProduct(storage.type, productId)) continue;
      const productMaximum = storage.maximumStock[productId] ?? null;
      const currentProductStock = storage.stock.get(productId) ?? 0;
      const configuredSpace = productMaximum === null
        ? Number.POSITIVE_INFINITY
        : Math.max(0, productMaximum - currentProductStock);
      const physicalSpace = Math.max(
        0,
        Math.floor((storage.capacityM3 - storage.usedM3) / product.volumeM3 + 1e-9),
      );
      const quantity = Math.min(remaining, configuredSpace, physicalSpace);
      if (quantity <= 0) continue;
      refunds.push({ buildingId: storage.buildingId, productId, quantity });
      storage.stock.set(productId, currentProductStock + quantity);
      storage.usedM3 += quantity * product.volumeM3;
      remaining -= quantity;
      if (remaining === 0) break;
    }
  }
  return refunds;
}

/**
 * Planeja o transporte diário de um armazém. Produtores abastecem até o estoque
 * máximo configurado e o espaço livre; as construções ligadas recebem apenas o
 * estoque acima do mínimo reservado. Cada carga consome Work Points do armazém.
 */
export type TransferBlockReason =
  | 'desired_reached'
  | 'no_space'
  | 'no_work_points'
  | 'warehouse_empty'
  | 'insufficient_stock';

export interface TransferAttempt {
  buildingId: string;
  productId: string;
  direction: TransferDirection;
  wanted: number;
  moved: number;
  // Preenchido só quando moved < wanted: o limite que impediu o restante.
  reason: TransferBlockReason | null;
}

export function planTransfers(warehouse: WarehouseLogistics, links: LogisticsLink[]): Transfer[] {
  return planTransfersDetailed(warehouse, links).transfers;
}

export function allocateProportionalStock(
  available: number,
  demands: { buildingId: string; quantity: number }[],
): Map<string, number> {
  const totalDemand = demands.reduce((total, item) => total + item.quantity, 0);
  const stockToAllocate = Math.min(Math.max(0, Math.floor(available)), totalDemand);
  if (totalDemand === 0 || stockToAllocate === 0) {
    return new Map(demands.map((item) => [item.buildingId, 0]));
  }

  const allocations = new Map<string, number>();
  const demandByBuilding = new Map(demands.map((item) => [item.buildingId, item.quantity]));
  const remainders = demands.map((item) => {
    const exactShare = (item.quantity * stockToAllocate) / totalDemand;
    const baseShare = Math.min(item.quantity, Math.floor(exactShare));
    allocations.set(item.buildingId, baseShare);
    return { buildingId: item.buildingId, remainder: exactShare - baseShare };
  });

  let remaining = stockToAllocate - [...allocations.values()].reduce((total, amount) => total + amount, 0);
  remainders.sort((a, b) => b.remainder - a.remainder || a.buildingId.localeCompare(b.buildingId));
  for (const item of remainders) {
    if (remaining === 0) break;
    const allocated = allocations.get(item.buildingId) ?? 0;
    const demand = demandByBuilding.get(item.buildingId) ?? 0;
    if (allocated >= demand) continue;
    allocations.set(item.buildingId, allocated + 1);
    remaining -= 1;
  }
  return allocations;
}

export function planTransfersDetailed(
  warehouse: WarehouseLogistics,
  links: LogisticsLink[],
  options: TransferPlanOptions = {},
): { transfers: Transfer[]; attempts: TransferAttempt[] } {
  const stock = new Map(warehouse.stock);
  let points = warehouse.workPoints;
  const transfers: Transfer[] = [];
  const attempts: TransferAttempt[] = [];
  const sorted = [...links].sort((a, b) => a.buildingId.localeCompare(b.buildingId));
  const plannedExtensionStocks = new Map(
    links
      .filter((link) => isWarehouseExtension(link.type))
      .map((link) => [link.buildingId, new Map(Object.entries(link.inputStocks ?? {}))]),
  );
  const extensionUsedM3 = (link: LogisticsLink) =>
    PRODUCTS.reduce(
      (total, product) =>
        total +
        (plannedExtensionStocks.get(link.buildingId)?.get(product.id) ?? 0) * product.volumeM3,
      0,
    );
  const extensionFreeUnits = (link: LogisticsLink, productId: string) => {
    const definition = getResidenceDefinition(link.type);
    const product = PRODUCTS.find((item) => item.id === productId);
    if (!definition || !product || product.volumeM3 <= 0) return 0;
    return Math.max(
      0,
      Math.floor(
        ((definition.storageCapacityM3 ?? 0) - extensionUsedM3(link)) /
          product.volumeM3 +
          1e-9,
      ),
    );
  };
  const usedM3 = () =>
    PRODUCTS.reduce((sum, product) => sum + (stock.get(product.id) ?? 0) * product.volumeM3, 0);

  const move = (
    link: LogisticsLink,
    direction: TransferDirection,
    input?: string,
    proportionalStockLimit?: number,
  ) => {
    const definition = getResidenceDefinition(link.type);
    const productId = input ?? (definition
      ? getSelectedOutputProductId(link.type, link.selectedOutputProductId)
      : null);
    const product = PRODUCTS.find((item) => item.id === productId);
    if (
      !definition ||
      !product ||
      (warehouse.allowedProductIds && !warehouse.allowedProductIds.includes(product.id))
    ) return;
    const isGenericInput =
      input !== undefined &&
      (definition.inputCapacities?.[input] !== undefined ||
        (isWarehouseExtension(link.type) &&
          definition.allowedStorageProductIds?.includes(input) === true));
    const currentInputStock = isGenericInput
      ? plannedExtensionStocks.get(link.buildingId)?.get(input) ?? link.inputStocks?.[input]
      : input === 'tools'
        ? link.toolStock
        : input === 'wood'
          ? link.woodStock
          : input === 'iron'
            ? link.ironStock
            : input === 'charcoal'
              ? link.charcoalStock
              : input === 'sugarcane'
                ? link.sugarcaneStock
                : undefined;
    const current = input ? currentInputStock ?? link.inputStocks?.[input] ?? 0 : link.stock;
    const capacityKey = isGenericInput
      ? `input:${input}` as const
      : input === 'tools' ||
      input === 'wood' ||
      input === 'iron' ||
      input === 'charcoal' ||
      input === 'sugarcane'
      ? input
      : input
        ? `input:${input}` as const
        : 'stock';
    const capacity = getStockCapacity(
      definition,
      capacityKey,
      link.stockLevels,
      link.selectedOutputProductId,
    );
    const inWarehouse = stock.get(product.id) ?? 0;
    const unitDemand = getTransportDemand(product.id, 1);
    const affordable = Math.floor(points / unitDemand + 1e-9);
    const wanted =
      direction === 'out'
        ? current
        : isWarehouseExtension(link.type) && input !== undefined
          ? extensionFreeUnits(link, product.id)
          : Math.max(0, capacity - current);
    const availableForTransfer = Math.max(
      0,
      inWarehouse - (warehouse.minimumStock.get(product.id) ?? 0),
    );
    const stockBlockReason: TransferBlockReason = inWarehouse > 0 ? 'insufficient_stock' : 'warehouse_empty';
    const limits: [number, TransferBlockReason][] =
      direction === 'out'
        ? [
            [
              Math.max(0, (warehouse.maximumStock.get(product.id) ?? Infinity) - inWarehouse),
              'desired_reached',
            ],
            [Math.max(0, Math.floor((warehouse.capacityM3 - usedM3()) / product.volumeM3 + 1e-9)), 'no_space'],
          ]
        : [[Math.min(availableForTransfer, proportionalStockLimit ?? availableForTransfer), stockBlockReason]];
    limits.push([affordable, 'no_work_points']);
    if (wanted <= 0) return;
    const [limit, limitReason] = limits.reduce((best, item) => (item[0] < best[0] ? item : best));
    const quantity = Math.min(wanted, limit);
    attempts.push({
      buildingId: link.buildingId,
      productId: product.id,
      direction,
      wanted,
      moved: quantity,
      reason: quantity < wanted ? limitReason : null,
    });
    if (quantity <= 0) return;
    points -= quantity * unitDemand;
    stock.set(product.id, inWarehouse + (direction === 'out' ? quantity : -quantity));
    if (direction === 'in' && isWarehouseExtension(link.type)) {
      const extensionStocks = plannedExtensionStocks.get(link.buildingId);
      if (extensionStocks) extensionStocks.set(product.id, current + quantity);
    }
    transfers.push({ buildingId: link.buildingId, productId: product.id, quantity, direction });
  };

  if (options.collectProduction !== false) {
    for (const link of sorted) {
      const definition = getResidenceDefinition(link.type);
      const kind = definition?.kind;
      if (
        kind === 'farm' ||
        kind === 'fishery' ||
        kind === 'resource' ||
        kind === 'workshop' ||
        kind === 'industry' ||
        Boolean(definition?.production && definition.stockProductId) ||
        Boolean(definition?.selectableOutputProducts)
      ) {
        move(link, 'out');
      }
    }
  }
  if (options.supplyDemand !== false) {
    const linkedDemands = new Map<
      string,
      { buildingId: string; buildingType: ResidenceType; quantity: number }[]
    >();
    const addDemand = (link: LogisticsLink, productId: string, quantity: number) => {
      if (quantity <= 0) return;
      const demands = linkedDemands.get(productId) ?? [];
      demands.push({
        buildingId: link.buildingId,
        buildingType: link.type,
        quantity,
      });
      linkedDemands.set(productId, demands);
    };
    for (const link of sorted) {
      const definition = getResidenceDefinition(link.type);
      if (definition?.kind === 'shop' && definition.stockProductId) {
        addDemand(
          link,
          definition.stockProductId,
          getStockCapacity(definition, 'stock', link.stockLevels) - link.stock,
        );
      }
      if (definition?.toolCapacity) {
        addDemand(link, 'tools', getStockCapacity(definition, 'tools', link.stockLevels) - (link.toolStock ?? 0));
      }
      if (definition?.woodCapacity) {
        addDemand(link, 'wood', getStockCapacity(definition, 'wood', link.stockLevels) - (link.woodStock ?? 0));
      }
      if (definition?.ironCapacity) {
        addDemand(link, 'iron', getStockCapacity(definition, 'iron', link.stockLevels) - (link.ironStock ?? 0));
      }
      if (definition?.charcoalCapacity) {
        addDemand(link, 'charcoal', getStockCapacity(definition, 'charcoal', link.stockLevels) - (link.charcoalStock ?? 0));
      }
      if (definition?.sugarcaneCapacity) {
        addDemand(
          link,
          'sugarcane',
          getStockCapacity(definition, 'sugarcane', link.stockLevels) - (link.sugarcaneStock ?? 0),
        );
      }
      if (definition) {
        if (isWarehouseExtension(link.type)) {
          const freeM3 = Math.max(
            0,
            (definition.storageCapacityM3 ?? 0) - extensionUsedM3(link),
          );
          const availableProducts = getActiveInputProductIds(
            definition,
            link.selectedInputProductId,
          )
            .map((productId) => ({
              productId,
              available: Math.max(
                0,
                (stock.get(productId) ?? 0) -
                  (warehouse.minimumStock.get(productId) ?? 0),
              ),
              volumeM3: PRODUCTS.find((product) => product.id === productId)?.volumeM3 ?? 0,
              quantity: 0,
            }))
            .filter((product) => product.available > 0 && product.volumeM3 > 0);
          const totalAvailableM3 = availableProducts.reduce(
            (total, product) => total + product.available * product.volumeM3,
            0,
          );
          const targetM3 = Math.min(freeM3, totalAvailableM3);
          if (targetM3 > 0 && totalAvailableM3 > 0) {
            let allocatedM3 = 0;
            for (const product of availableProducts) {
              product.quantity = Math.min(
                product.available,
                Math.floor(
                  (targetM3 * product.available * product.volumeM3) /
                    totalAvailableM3 /
                    product.volumeM3 +
                    1e-9,
                ),
              );
              allocatedM3 += product.quantity * product.volumeM3;
            }
            let remainingM3 = Math.max(0, freeM3 - allocatedM3);
            for (const product of availableProducts) {
              const extra = Math.min(
                product.available - product.quantity,
                Math.floor(remainingM3 / product.volumeM3 + 1e-9),
              );
              product.quantity += extra;
              remainingM3 -= extra * product.volumeM3;
            }
            for (const product of availableProducts) {
              addDemand(link, product.productId, product.quantity);
            }
          }
        } else {
          for (const productId of getActiveInputProductIds(definition, link.selectedInputProductId)) {
            addDemand(
              link,
              productId,
              getStockCapacity(definition, `input:${productId}`, link.stockLevels) -
                (link.inputStocks?.[productId] ?? 0),
            );
          }
        }
      }
    }
    const linkedAllocations = new Map<string, number>();
    for (const [productId, demands] of linkedDemands) {
      const available = Math.max(
        0,
        (stock.get(productId) ?? 0) - (warehouse.minimumStock.get(productId) ?? 0),
      );
      const allocate = (
        candidates: typeof demands,
        quantity: number,
      ) =>
        allocateProportionalStock(
          quantity,
          candidates.map((item) => ({
            buildingId: `${item.buildingId}:${productId}`,
            quantity: item.quantity,
          })),
        );
      const regularDemands = demands.filter((item) => !isWarehouseExtension(item.buildingType));
      const extensionDemands = demands.filter((item) => isWarehouseExtension(item.buildingType));
      const regularAllocation = allocate(regularDemands, available);
      const regularAllocated = [...regularAllocation.values()].reduce(
        (total, quantity) => total + quantity,
        0,
      );
      const extensionAllocation = allocate(
        extensionDemands,
        Math.max(0, available - regularAllocated),
      );
      for (const [buildingId, quantity] of [...regularAllocation, ...extensionAllocation]) {
        linkedAllocations.set(buildingId, quantity);
      }
    }
    for (const link of sorted) {
      const definition = getResidenceDefinition(link.type);
      const allocationFor = (productId: string | undefined) =>
        productId ? linkedAllocations.get(`${link.buildingId}:${productId}`) : undefined;
      if (definition?.kind === 'shop' && definition.stockProductId) {
        move(link, 'in', undefined, allocationFor(definition.stockProductId));
      }
      if (definition?.toolCapacity) move(link, 'in', 'tools', allocationFor('tools'));
      if (definition?.woodCapacity) move(link, 'in', 'wood', allocationFor('wood'));
      if (definition?.ironCapacity) move(link, 'in', 'iron', allocationFor('iron'));
      if (definition?.charcoalCapacity) move(link, 'in', 'charcoal', allocationFor('charcoal'));
      if (definition?.sugarcaneCapacity) {
        move(link, 'in', 'sugarcane', allocationFor('sugarcane'));
      }
      if (definition) {
        for (const productId of getActiveInputProductIds(definition, link.selectedInputProductId)) {
          move(link, 'in', productId, allocationFor(productId));
        }
      }
    }
  }
  return { transfers, attempts };
}

export function planWarehouseExtensionSupply(
  extension: LogisticsLink,
  destinations: LogisticsLink[],
  workPoints: number,
): { transfers: Transfer[]; attempts: TransferAttempt[] } {
  const definition = getResidenceDefinition(extension.type);
  if (!definition || !isWarehouseExtension(extension.type)) {
    throw new RangeError('O abastecimento exige uma extensão de armazém.');
  }
  const supplyDestinations = destinations.filter(
    (destination) => !isWarehouseExtension(destination.type),
  );
  return planTransfersDetailed(
    {
      stock: new Map(Object.entries(extension.inputStocks ?? {})),
      minimumStock: new Map(),
      maximumStock: new Map(),
      capacityM3: 0,
      workPoints: Math.max(0, workPoints),
      allowedProductIds: definition.allowedStorageProductIds,
    },
    supplyDestinations,
    { collectProduction: false, supplyDemand: true },
  );
}

export function planInactiveGalpaoEvacuation(
  warehouse: WarehouseLogistics,
  galpao: LogisticsLink,
): { transfers: Transfer[]; attempts: TransferAttempt[] } {
  if (galpao.type !== 'galpao') {
    throw new RangeError('A transferência exige um Galpão como origem.');
  }
  if (
    !Number.isFinite(warehouse.capacityM3) ||
    warehouse.capacityM3 < 0 ||
    !Number.isFinite(warehouse.workPoints) ||
    warehouse.workPoints < 0
  ) {
    throw new RangeError('A capacidade ou os Work Points do armazém são inválidos.');
  }

  const productsById = new Map(PRODUCTS.map((product) => [product.id, product]));
  let usedM3 = 0;
  for (const [productId, quantity] of warehouse.stock) {
    const product = productsById.get(productId);
    if (
      !product ||
      !Number.isSafeInteger(quantity) ||
      quantity < 0
    ) {
      throw new RangeError(`O estoque de ${productId} no armazém é inválido.`);
    }
    usedM3 += quantity * product.volumeM3;
  }

  const allowedProductIds = (RESIDENCES.galpao.allowedStorageProductIds ?? [])
    .filter((productId) =>
      warehouse.allowedProductIds === undefined ||
      warehouse.allowedProductIds.includes(productId),
    );
  let freeM3 = Math.max(0, warehouse.capacityM3 - usedM3);
  let remainingWorkPoints = warehouse.workPoints;
  const transfers: Transfer[] = [];
  const attempts: TransferAttempt[] = [];

  for (const productId of allowedProductIds) {
    const available = galpao.inputStocks?.[productId] ?? 0;
    if (!Number.isSafeInteger(available) || available < 0) {
      throw new RangeError(`O estoque de ${productId} no Galpão é inválido.`);
    }
    if (available === 0) continue;

    const product = productsById.get(productId);
    if (!product || product.volumeM3 <= 0) {
      throw new RangeError(`O produto ${productId} não pode ser armazenado.`);
    }
    const unitDemand = getTransportDemand(productId, 1);
    const capacityLimit = Math.floor(freeM3 / product.volumeM3 + 1e-9);
    const workPointLimit = Math.floor(remainingWorkPoints / unitDemand + 1e-9);
    const quantity = Math.min(available, capacityLimit, workPointLimit);
    const reason: TransferBlockReason | null =
      quantity < available
        ? capacityLimit <= workPointLimit
          ? 'no_space'
          : 'no_work_points'
        : null;
    attempts.push({
      buildingId: galpao.buildingId,
      productId,
      direction: 'out',
      wanted: available,
      moved: quantity,
      reason,
    });
    if (quantity <= 0) continue;

    transfers.push({
      buildingId: galpao.buildingId,
      productId,
      quantity,
      direction: 'out',
    });
    freeM3 -= quantity * product.volumeM3;
    remainingWorkPoints -= quantity * unitDemand;
  }
  return { transfers, attempts };
}

export interface ExtensionCollectionSourceInventory {
  stock: ReadonlyMap<string, number>;
  minimumStock?: ReadonlyMap<string, number>;
}

export function planWarehouseExtensionCollection(
  extension: LogisticsLink,
  sources: LogisticsLink[],
  workPoints: number,
  sourceInventories: ReadonlyMap<string, ExtensionCollectionSourceInventory> = new Map(),
): { transfers: Transfer[]; attempts: TransferAttempt[] } {
  const definition = getResidenceDefinition(extension.type);
  if (!definition || !isWarehouseExtension(extension.type)) {
    throw new RangeError('A coleta ativa exige uma extensão de armazém.');
  }
  const allowedProductIds = definition.allowedStorageProductIds ?? [];
  const productsById = new Map(PRODUCTS.map((product) => [product.id, product]));
  const storedM3 = allowedProductIds.reduce(
    (total, productId) =>
      total +
      (extension.inputStocks?.[productId] ?? 0) *
        (productsById.get(productId)?.volumeM3 ?? 0),
    0,
  );
  let freeM3 = Math.max(0, (definition.storageCapacityM3 ?? 0) - storedM3);
  let remainingWorkPoints = Math.max(0, workPoints);
  const transfers: Transfer[] = [];
  const attempts: TransferAttempt[] = [];

  for (const source of [...sources].sort((a, b) => a.buildingId.localeCompare(b.buildingId))) {
    if (
      source.type === 'galpao' &&
      (source.galpaoCollectActive || extension.galpaoEqualizationActive)
    ) {
      continue;
    }

    const isWarehouse = source.type === 'warehouse';
    const isExtension = isWarehouseExtension(source.type);
    for (const productId of allowedProductIds) {
      if (
        !isWarehouse &&
        !isExtension &&
        getSelectedOutputProductId(source.type, source.selectedOutputProductId) !== productId
      ) {
        continue;
      }
      const product = productsById.get(productId);
      if (!product || product.volumeM3 <= 0) continue;
      const inventory = sourceInventories.get(source.buildingId);
      const quantityInSource = inventory
        ? inventory.stock.get(productId) ?? 0
        : isExtension
          ? source.inputStocks?.[productId] ?? 0
          : source.stock;
      const available = Math.max(
        0,
        quantityInSource - (inventory?.minimumStock?.get(productId) ?? 0),
      );
      if (available <= 0) continue;

      const unitDemand = getTransportDemand(productId, 1);
      const capacityLimit = Math.floor(freeM3 / product.volumeM3 + 1e-9);
      const workPointLimit = Math.floor(remainingWorkPoints / unitDemand + 1e-9);
      const quantity = Math.min(available, capacityLimit, workPointLimit);
      const reason: TransferBlockReason | null =
        quantity < available
          ? capacityLimit <= workPointLimit
            ? 'no_space'
            : 'no_work_points'
          : null;
      attempts.push({
        buildingId: source.buildingId,
        productId,
        direction: 'out',
        wanted: available,
        moved: quantity,
        reason,
      });
      if (quantity <= 0) continue;

      transfers.push({
        buildingId: source.buildingId,
        productId,
        quantity,
        direction: 'out',
      });
      freeM3 -= quantity * product.volumeM3;
      remainingWorkPoints -= quantity * unitDemand;
    }
  }
  return { transfers, attempts };
}

export type WarehouseTradeMode = 'sell' | 'buy';

export interface TradeWarehouse {
  id: string;
  ownerId: string;
  municipalityMayorId?: string;
  type: ResidenceType;
  x: number;
  y: number;
  capacityM3: number;
  workPoints: number;
  stock: Map<string, number>;
  extensionStocks?: WarehouseExtensionStock[];
  settings: Map<
    string,
    { minimumStock: number; maximumStock: number | null; price: number; mode: WarehouseTradeMode }
  >;
}

export interface WarehouseTrade {
  buyerId: string;
  sellerId: string;
  productId: string;
  quantity: number;
  extensionWithdrawals?: WarehouseExtensionWithdrawal[];
  // Valor unitário definido pelo vendedor.
  price: number;
}

export function getWarehouseTradeWorkPointBudget(
  dailyWorkPoints: number,
  workPointsAlreadySpent: number,
): number {
  if (
    !Number.isFinite(dailyWorkPoints) ||
    dailyWorkPoints < 0 ||
    !Number.isFinite(workPointsAlreadySpent) ||
    workPointsAlreadySpent < 0
  ) {
    throw new RangeError('O orçamento de Work Points do armazém precisa ser finito e não negativo.');
  }
  return Math.max(
    0,
    Math.min(dailyWorkPoints / 2, dailyWorkPoints - workPointsAlreadySpent),
  );
}

/**
 * Compras entre armazéns de donos diferentes dentro de LINK_RADIUS, exceto entre uma
 * conta municipal e os armazéns pessoais do prefeito atual. O vendedor oferece o que excede
 * seu estoque mínimo (modo venda) ao preço dele; o comprador (modo compra) quer chegar ao
 * estoque máximo, limitado pela capacidade natural quando usa MAX, e só paga se o preço for
 * menor que o seu limite. As ofertas
 * mais baratas são atendidas primeiro entre todos os fornecedores; o comprador gasta Work
 * Points de transporte e espaço livre em m³.
 */
export function planWarehouseTrades(
  warehouses: TradeWarehouse[],
  onlyBuyerId?: string,
): WarehouseTrade[] {
  const stock = new Map(warehouses.map((item) => [item.id, new Map(item.stock)]));
  const extensionStocks = new Map(
    warehouses.map((item) => [
      item.id,
      (item.extensionStocks ?? []).map((extension) => ({
        ...extension,
        stock: new Map(extension.stock),
      })),
    ]),
  );
  const points = new Map(warehouses.map((item) => [item.id, item.workPoints]));
  const offers: { seller: TradeWarehouse; buyer: TradeWarehouse; productId: string; price: number }[] = [];

  for (const seller of warehouses) {
    for (const [productId, offer] of seller.settings) {
      if (offer.mode !== 'sell' || !canStoreProduct(seller.type, productId)) continue;
      for (const buyer of warehouses) {
        if (onlyBuyerId && buyer.id !== onlyBuyerId) continue;
        const want = buyer.settings.get(productId);
        const tradesWithMayor =
          (seller.municipalityMayorId !== undefined &&
            buyer.ownerId === seller.municipalityMayorId) ||
          (buyer.municipalityMayorId !== undefined &&
            seller.ownerId === buyer.municipalityMayorId);
        if (
          buyer.ownerId === seller.ownerId ||
          tradesWithMayor ||
          want?.mode !== 'buy' ||
          offer.price > want.price ||
          !canStoreProduct(buyer.type, productId) ||
          !isWithinLinkRadius(buyer, seller)
        ) {
          continue;
        }
        offers.push({ seller, buyer, productId, price: offer.price });
      }
    }
  }
  offers.sort(
    (a, b) =>
      a.price - b.price ||
      a.seller.id.localeCompare(b.seller.id) ||
      a.buyer.id.localeCompare(b.buyer.id) ||
      a.productId.localeCompare(b.productId),
  );

  const trades: WarehouseTrade[] = [];
  for (const { seller, buyer, productId, price } of offers) {
    const product = PRODUCTS.find((item) => item.id === productId);
    if (!product) continue;
    const sellerStock = stock.get(seller.id)!;
    const buyerStock = stock.get(buyer.id)!;
    const eligibleExtensions = (extensionStocks.get(seller.id) ?? []).filter(
      (extension) =>
        (extension.stock.get(productId) ?? 0) > 0 &&
        getBuildingDistance(extension, seller) + getBuildingDistance(seller, buyer) <= LINK_RADIUS,
    );
    const totalExtensionQuantity = (extensionStocks.get(seller.id) ?? []).reduce(
      (total, extension) => total + (extension.stock.get(productId) ?? 0),
      0,
    );
    const eligibleExtensionQuantity = eligibleExtensions.reduce(
      (total, extension) => total + (extension.stock.get(productId) ?? 0),
      0,
    );
    const totalSurplus = Math.max(
      0,
      (sellerStock.get(productId) ?? 0) +
        totalExtensionQuantity -
        (seller.settings.get(productId)?.minimumStock ?? 0),
    );
    const surplus = Math.min(
      totalSurplus,
      (sellerStock.get(productId) ?? 0) + eligibleExtensionQuantity,
    );
    const maximumStock = buyer.settings.get(productId)?.maximumStock ?? Infinity;
    const need = maximumStock - (buyerStock.get(productId) ?? 0);
    const usedM3 = PRODUCTS.reduce((sum, item) => sum + (buyerStock.get(item.id) ?? 0) * item.volumeM3, 0);
    const unitDemand = getTransportDemand(productId, 1);
    const quantity = Math.min(
      surplus,
      need,
      Math.floor((buyer.capacityM3 - usedM3) / product.volumeM3 + 1e-9),
      Math.floor((points.get(buyer.id) ?? 0) / unitDemand + 1e-9),
    );
    if (quantity <= 0) continue;
    const warehouseQuantity = Math.min(sellerStock.get(productId) ?? 0, quantity);
    sellerStock.set(productId, (sellerStock.get(productId) ?? 0) - warehouseQuantity);
    let remainingExtensionQuantity = quantity - warehouseQuantity;
    const extensionWithdrawals: WarehouseExtensionWithdrawal[] = [];
    for (const extension of eligibleExtensions) {
      const currentExtensionStock = extension.stock.get(productId) ?? 0;
      const withdrawn = Math.min(currentExtensionStock, remainingExtensionQuantity);
      if (withdrawn <= 0) continue;
      extension.stock.set(productId, currentExtensionStock - withdrawn);
      extensionWithdrawals.push({ buildingId: extension.buildingId, quantity: withdrawn });
      remainingExtensionQuantity -= withdrawn;
      if (remainingExtensionQuantity === 0) break;
    }
    buyerStock.set(productId, (buyerStock.get(productId) ?? 0) + quantity);
    points.set(buyer.id, (points.get(buyer.id) ?? 0) - quantity * unitDemand);
    trades.push({
      buyerId: buyer.id,
      sellerId: seller.id,
      productId,
      quantity,
      price,
      ...(extensionWithdrawals.length > 0 ? { extensionWithdrawals } : {}),
    });
  }
  return trades;
}
