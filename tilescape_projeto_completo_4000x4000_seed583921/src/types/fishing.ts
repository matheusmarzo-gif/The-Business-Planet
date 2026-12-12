import type { ProductionRule, ResidenceDefinition } from './residence.js';
import { MAX_WORK_POINTS_TARGET } from './residence.js';
import { BUILDING_CONFIGS, GAME_RULES } from '../generated/gameConfig.js';

export const FISH_WORK_POINTS = BUILDING_CONFIGS.fishery.production.workPointsPerUnit;
export const TOOL_DEMAND_PER_WORKER = GAME_RULES.work.tools.demandPerWorkerPerDay;
export const INITIAL_PENALTY = GAME_RULES.work.tools.initialEfficiencyPenalty;
export const PENALTY_STEP = GAME_RULES.work.tools.efficiencyPenaltyStep;
export const MAX_PENALTY = GAME_RULES.work.tools.maximumEfficiencyPenalty;

/**
 * Demanda diária de Ferramentas: 0,05 por funcionário. A parte inteira é certa e a
 * fração é a probabilidade de gerar mais uma unidade (0,35 = 35% de chance de 1).
 */
export function rollToolDemand(
  workers: number,
  random: () => number = Math.random,
  perWorker: number = TOOL_DEMAND_PER_WORKER,
): number {
  const expected = Math.max(0, workers) * perWorker;
  const whole = Math.floor(expected + 1e-9);
  return whole + (random() < expected - whole ? 1 : 0);
}

/**
 * Atualiza a penalidade de eficiência: ao faltar Ferramentas ela começa em 30% e sobe
 * 10 pontos por dia até 90%; ao suprir a demanda, cai 10 pontos por dia até zerar.
 */
export function nextEfficiencyPenalty(current: number, demandMet: boolean): number {
  if (demandMet) return Math.max(0, current - PENALTY_STEP);
  return current <= 0 ? INITIAL_PENALTY : Math.min(MAX_PENALTY, current + PENALTY_STEP);
}

/**
 * Produção diária do Pesqueiro: cada peixe usa 100 Work Points efetivos, e a fração
 * restante é a probabilidade de produzir mais um. O que exceder o espaço livre é perdido.
 */
export function planFishing(input: {
  progress: number;
  workPoints: number;
  penalty: number;
  freeSpace: number;
}, random: () => number = Math.random): { fish: number; progress: number } {
  const total = input.progress + Math.max(0, input.workPoints) * (1 - input.penalty / 100);
  const expected = total / FISH_WORK_POINTS;
  const whole = Math.floor(expected + 1e-9);
  const fraction = Math.max(0, expected - whole);
  const possible = whole + (fraction > 0 && random() < fraction ? 1 : 0);
  const fish = Math.max(0, Math.min(possible, input.freeSpace));
  return { fish, progress: 0 };
}

export interface ProductionInput {
  progress: number;
  workPoints: number;
  penalty: number;
  freeSpace: number;
  wood?: number;
  iron?: number;
  charcoal?: number;
  tools?: number;
  batchStock?: number;
  inputStocks?: Readonly<Record<string, number>>;
}

export interface ProductionResult {
  units: number;
  progress: number;
  woodUsed: number;
  ironUsed: number;
  charcoalUsed: number;
  toolsUsed: number;
  batchStockUsed: number;
  inputStocksUsed: Record<string, number>;
}

export interface ProductionStockUsage {
  woodUsed: number;
  ironUsed: number;
  charcoalUsed: number;
  inputStocksUsed: Record<string, number>;
}

export function hasInsufficientProductionInputs(
  rule: ProductionRule,
  input: ProductionInput,
): boolean {
  if (rule.mode !== 'batch') return false;
  const batchSize = rule.batchSize ?? 1;
  const result = planProduction(
    rule,
    {
      ...input,
      progress: 0,
      workPoints: rule.workPointsPerUnit,
      freeSpace: batchSize,
    },
    () => 1,
  );
  return result.units < batchSize;
}

export function routeProductionStockUsage(
  definition: Pick<ResidenceDefinition, 'inputCapacities'>,
  result: ProductionResult,
): ProductionStockUsage {
  const inputStocksUsed = Object.fromEntries(
    Object.entries(result.inputStocksUsed).filter(
      ([productId]) => definition.inputCapacities?.[productId] !== undefined,
    ),
  );
  return {
    woodUsed: definition.inputCapacities?.wood === undefined ? result.woodUsed : 0,
    ironUsed: definition.inputCapacities?.iron === undefined ? result.ironUsed : 0,
    charcoalUsed:
      definition.inputCapacities?.charcoal === undefined ? result.charcoalUsed : 0,
    inputStocksUsed,
  };
}

export function getMaximumProductionWorkPoints(
  rule: ProductionRule,
  stockByProduct: Readonly<Record<string, number>>,
  freeOutputSpace = Infinity,
): number {
  if (Number.isNaN(freeOutputSpace) || freeOutputSpace < 0) {
    throw new RangeError('O espaço livre do estoque de produção precisa ser não negativo.');
  }
  if (rule.mode === 'chance') {
    return Math.min(
      MAX_WORK_POINTS_TARGET,
      Math.ceil(freeOutputSpace * rule.workPointsPerUnit),
    );
  }
  if (rule.mode !== 'batch') return 0;

  const inputsPerBatch = new Map<string, number>();
  const addInput = (productId: string, quantity: number) => {
    if (quantity > 0) {
      inputsPerBatch.set(productId, (inputsPerBatch.get(productId) ?? 0) + quantity);
    }
  };
  for (const [productId, quantity] of Object.entries(rule.batchInputs ?? {})) {
    addInput(productId, quantity);
  }
  addInput('wood', rule.batchWood ?? 0);
  addInput('iron', rule.batchIron ?? 0);
  addInput('charcoal', rule.batchCharcoal ?? 0);
  addInput('tools', rule.batchTools ?? 0);
  for (const [productId, quantity] of Object.entries(rule.batchInputRates ?? {})) {
    addInput(productId, quantity);
  }
  if (rule.batchStockProductId) {
    addInput(rule.batchStockProductId, rule.batchStockAmount ?? 0);
  }
  if (inputsPerBatch.size === 0) return 0;

  let possibleBatches = Math.floor(freeOutputSpace / (rule.batchSize ?? 1));
  for (const [productId, quantityPerBatch] of inputsPerBatch) {
    const stock = stockByProduct[productId] ?? 0;
    if (!Number.isFinite(stock) || stock < 0) {
      throw new RangeError(`O estoque de ${productId} para produção é inválido.`);
    }
    possibleBatches = Math.min(
      possibleBatches,
      Math.floor(stock / quantityPerBatch + 1e-9),
    );
  }
  if (!Number.isFinite(possibleBatches)) return 0;
  return Math.min(
    MAX_WORK_POINTS_TARGET,
    Math.floor(possibleBatches * rule.workPointsPerUnit + 1e-9),
  );
}

/**
 * Produção diária de uma construção produtiva. Os Work Points são reduzidos pela
 * penalidade de Ferramentas. Veja `ProductionRule` para os três modos.
 */
export function planProduction(
  rule: ProductionRule,
  input: ProductionInput,
  random: () => number = Math.random,
): ProductionResult {
  const free = Math.max(0, input.freeSpace);
  const effective = Math.max(0, input.workPoints) * (1 - input.penalty / 100);
  const roundExpected = (expected: number) => {
    const whole = Math.floor(expected + 1e-9);
    const fraction = Math.max(0, expected - whole);
    return whole + (fraction > 0 && random() < fraction ? 1 : 0);
  };
  if (rule.mode === 'accumulate') {
    const total = input.progress + effective;
    const possible = Math.floor(total / rule.workPointsPerUnit + 1e-9);
    const units = Math.max(0, Math.min(possible, free));
    return {
      units,
      progress: units < possible ? 0 : Math.max(0, total - units * rule.workPointsPerUnit),
      woodUsed: 0,
      ironUsed: 0,
      charcoalUsed: 0,
      toolsUsed: 0,
      batchStockUsed: 0,
      inputStocksUsed: {},
    };
  }
  if (rule.mode === 'chance') {
    const expected = (input.progress + effective) / rule.workPointsPerUnit;
    const whole = Math.floor(expected + 1e-9);
    const fraction = Math.max(0, expected - whole);
    const units = whole + (fraction > 0 && random() < fraction ? 1 : 0);
    return {
      units: Math.min(units, free),
      progress: 0,
      woodUsed: 0,
      ironUsed: 0,
      charcoalUsed: 0,
      toolsUsed: 0,
      batchStockUsed: 0,
      inputStocksUsed: {},
    };
  }
  const batchSize = rule.batchSize ?? 1;
  const total = input.progress + effective;
  const expectedCycles = total / rule.workPointsPerUnit;
  const wantedWholeCycles = Math.floor(expectedCycles + 1e-9);
  const fractionalCycle = Math.max(0, expectedCycles - wantedWholeCycles);
  const requiredInputs = new Map<string, number>();
  const addRequiredInput = (productId: string, quantity: number) => {
    if (quantity > 0) {
      requiredInputs.set(productId, (requiredInputs.get(productId) ?? 0) + quantity);
    }
  };
  for (const [productId, quantity] of Object.entries(rule.batchInputs ?? {})) {
    addRequiredInput(productId, quantity);
  }
  addRequiredInput('wood', rule.batchWood ?? 0);
  addRequiredInput('iron', rule.batchIron ?? 0);
  addRequiredInput('charcoal', rule.batchCharcoal ?? 0);
  addRequiredInput('tools', rule.batchTools ?? 0);

  const rateWholeInputs = new Map<string, number>();
  for (const [productId, rate] of Object.entries(rule.batchInputRates ?? {})) {
    const whole = Math.floor(rate + 1e-9);
    if (whole > 0) {
      rateWholeInputs.set(productId, whole);
      addRequiredInput(productId, whole);
    }
  }
  const getInputStock = (productId: string) =>
    input.inputStocks?.[productId] ??
    (productId === 'wood'
      ? input.wood ?? 0
      : productId === 'iron'
        ? input.iron ?? 0
        : productId === 'charcoal'
          ? input.charcoal ?? 0
          : productId === 'tools'
            ? input.tools ?? 0
            : 0);
  const batchStockAvailable = input.batchStock ??
    (rule.batchStockProductId ? input.inputStocks?.[rule.batchStockProductId] : undefined) ??
    0;
  const stockLimitedCycles = [...requiredInputs].reduce(
    (availableCycles, [productId, amount]) =>
      Math.min(availableCycles, Math.floor(getInputStock(productId) / amount)),
    Infinity,
  );
  const batchStockAmount = rule.batchStockAmount ?? 0;
  const batchStockLimitedCycles = batchStockAmount > 0
    ? Math.floor(batchStockAvailable / batchStockAmount)
    : Infinity;
  const capacityCycles = Math.floor(free / batchSize);
  const maximumCycles = Math.min(capacityCycles, stockLimitedCycles, batchStockLimitedCycles);
  let batches = Math.min(wantedWholeCycles, maximumCycles);
  if (
    fractionalCycle > 0 &&
    batches === wantedWholeCycles &&
    maximumCycles > wantedWholeCycles &&
    random() < fractionalCycle
  ) {
    batches += 1;
  }

  const inputStocksUsed: Record<string, number> = {};
  for (const [productId, quantity] of requiredInputs) {
    inputStocksUsed[productId] = quantity * batches;
  }
  for (const [productId, rate] of Object.entries(rule.batchInputRates ?? {})) {
    const whole = rateWholeInputs.get(productId) ?? 0;
    const fraction = Math.max(0, rate - whole);
    let fractionalUse = 0;
    for (let cycle = 0; cycle < batches && fraction > 0; cycle += 1) {
      if (random() < fraction) fractionalUse += 1;
    }
    const availableStock = getInputStock(productId);
    const fixedUse = inputStocksUsed[productId] ?? 0;
    inputStocksUsed[productId] = fixedUse + Math.min(
      Math.max(0, availableStock - fixedUse),
      fractionalUse,
    );
  }

  const bonusUnits =
    rule.bonusUnitsPerBatch && rule.bonusUnitProbability
      ? roundExpected(batches * rule.bonusUnitsPerBatch * rule.bonusUnitProbability)
      : 0;
  const units = Math.min(free, batches * batchSize + bonusUnits);
  return {
    units,
    progress: 0,
    woodUsed: inputStocksUsed.wood ?? 0,
    ironUsed: inputStocksUsed.iron ?? 0,
    charcoalUsed: inputStocksUsed.charcoal ?? 0,
    toolsUsed: inputStocksUsed.tools ?? 0,
    batchStockUsed: batches * batchStockAmount,
    inputStocksUsed,
  };
}
