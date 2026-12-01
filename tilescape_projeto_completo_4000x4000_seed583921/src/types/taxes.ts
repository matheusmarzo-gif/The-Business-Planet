import { roundCurrency } from './currency.js';

export const MAX_CITY_OWNED_TILES = 15_000;
export const MAX_PLAYER_OWNED_TILES = 850_000;

const CAPITAL_TAX_BANDS = [
  { upper: 1_000_000, rate: 0 },
  { upper: 5_000_000, rate: 0.005 },
  { upper: 40_000_000, rate: 0.008 },
  { upper: 100_000_000, rate: 0.012 },
  { upper: 400_000_000, rate: 0.02 },
  { upper: 1_000_000_000, rate: 0.03 },
  { upper: Number.POSITIVE_INFINITY, rate: 0.05 },
] as const;

const TERRITORY_TAX_BANDS = [
  { lower: 0, upper: 300, amountPerTile: 0, profitRate: 0 },
  { lower: 300, upper: 600, amountPerTile: 100, profitRate: 0 },
  { lower: 600, upper: 1_200, amountPerTile: 200, profitRate: 0 },
  { lower: 1_200, upper: 2_000, amountPerTile: 400, profitRate: 0 },
  { lower: 2_000, upper: 4_000, amountPerTile: 1_000, profitRate: 0 },
  { lower: 4_000, upper: 8_000, amountPerTile: 2_000, profitRate: 0 },
  { lower: 8_000, upper: 12_000, amountPerTile: 4_000, profitRate: 0 },
  { lower: 12_000, upper: 16_000, amountPerTile: 8_000, profitRate: 0 },
  { lower: 16_000, upper: 32_000, amountPerTile: 16_000, profitRate: 0.01 },
  { lower: 32_000, upper: 64_000, amountPerTile: 32_000, profitRate: 0.03 },
  { lower: 64_000, upper: 90_000, amountPerTile: 50_000, profitRate: 0.07 },
  { lower: 90_000, upper: 120_000, amountPerTile: 100_000, profitRate: 0.15 },
  { lower: 120_000, upper: 160_000, amountPerTile: 150_000, profitRate: 0.25 },
  { lower: 160_000, upper: 250_000, amountPerTile: 200_000, profitRate: 0.35 },
  { lower: 250_000, upper: 350_000, amountPerTile: 300_000, profitRate: 0.55 },
  { lower: 350_000, upper: 500_000, amountPerTile: 400_000, profitRate: 0.65 },
  { lower: 500_000, upper: 700_000, amountPerTile: 500_000, profitRate: 0.75 },
  { lower: 700_000, upper: MAX_PLAYER_OWNED_TILES, amountPerTile: 600_000, profitRate: 0.9 },
] as const;

export interface AnnualTaxAmounts {
  capitalTax: number;
  territoryTax: number;
  profitTax: number;
  totalTax: number;
  profitTaxRate: number;
}

export function calculateCapitalTax(walletBalance: number): number {
  if (!Number.isFinite(walletBalance)) {
    throw new RangeError('O saldo monetário para imposto sobre capital precisa ser finito.');
  }
  const taxableCapital = Math.max(0, walletBalance);
  let tax = 0;
  let lower = 0;
  for (const band of CAPITAL_TAX_BANDS) {
    const taxableInBand = Math.max(0, Math.min(taxableCapital, band.upper) - lower);
    tax += taxableInBand * band.rate;
    if (taxableCapital <= band.upper) break;
    lower = band.upper;
  }
  return roundCurrency(tax);
}

export function calculateTerritoryAndProfitTax(
  ownedTiles: number,
  previousYearProfit: number,
): Pick<AnnualTaxAmounts, 'territoryTax' | 'profitTax' | 'profitTaxRate'> {
  if (!Number.isSafeInteger(ownedTiles) || ownedTiles < 0) {
    throw new RangeError('A quantidade de tiles tributáveis precisa ser um inteiro não negativo.');
  }
  if (!Number.isFinite(previousYearProfit)) {
    throw new RangeError('O lucro do ano anterior precisa ser finito.');
  }

  let territoryTax = 0;
  let profitTaxRate = 0;
  for (const band of TERRITORY_TAX_BANDS) {
    const tilesInBand = Math.max(0, Math.min(ownedTiles, band.upper) - band.lower);
    territoryTax += tilesInBand * band.amountPerTile;
    if (ownedTiles >= band.lower && band.lower > 0) profitTaxRate = band.profitRate;
  }

  return {
    territoryTax: roundCurrency(territoryTax),
    profitTax: roundCurrency(Math.max(0, previousYearProfit) * profitTaxRate),
    profitTaxRate,
  };
}

export function calculateAnnualTaxes(input: {
  walletBalance: number;
  ownedTiles: number;
  previousYearProfit: number;
}): AnnualTaxAmounts {
  const capitalTax = calculateCapitalTax(input.walletBalance);
  const { territoryTax, profitTax, profitTaxRate } = calculateTerritoryAndProfitTax(
    input.ownedTiles,
    input.previousYearProfit,
  );
  return {
    capitalTax,
    territoryTax,
    profitTax,
    totalTax: roundCurrency(capitalTax + territoryTax + profitTax),
    profitTaxRate,
  };
}

export function allocateCurrencyByWeight(
  amount: number,
  weightedTargets: readonly { id: string; weight: number }[],
): Map<string, number> {
  if (!Number.isFinite(amount) || amount < 0) {
    throw new RangeError('O valor a distribuir precisa ser finito e não negativo.');
  }
  if (
    weightedTargets.some(
      (target) => !Number.isFinite(target.weight) || target.weight < 0,
    )
  ) {
    throw new RangeError('Os pesos da distribuição precisam ser finitos e não negativos.');
  }
  const totalWeight = weightedTargets.reduce((total, target) => total + target.weight, 0);
  if (!Number.isFinite(totalWeight)) {
    throw new RangeError('A soma dos pesos da distribuição precisa ser finita.');
  }
  if (amount > 0 && totalWeight <= 0) {
    throw new RangeError('A distribuição exige pelo menos um peso positivo.');
  }

  const amountInCents = Math.round(roundCurrency(amount) * 100);
  if (!Number.isSafeInteger(amountInCents)) {
    throw new RangeError('O valor a distribuir excede a precisão monetária segura.');
  }
  const allocations = new Map<string, number>();
  const fractionalShares: { index: number; fraction: number }[] = [];
  let assignedCents = 0;
  const sharesInCents = weightedTargets.map((target, index) => {
    const exactShare = totalWeight > 0 ? amountInCents * (target.weight / totalWeight) : 0;
    const cents = Math.floor(exactShare);
    fractionalShares.push({ index, fraction: exactShare - cents });
    assignedCents += cents;
    return cents;
  });
  fractionalShares
    .filter(({ index }) => weightedTargets[index].weight > 0)
    .sort((left, right) => right.fraction - left.fraction || left.index - right.index)
    .slice(0, amountInCents - assignedCents)
    .forEach(({ index }) => {
      sharesInCents[index] += 1;
    });
  weightedTargets.forEach((target, index) => {
    allocations.set(target.id, sharesInCents[index] / 100);
  });
  return allocations;
}

export function exceedsOwnedTileLimits(input: {
  cityTiles: number;
  playerTiles: number;
  additionalTiles: number;
}): 'city_tile_limit' | 'world_tile_limit' | null {
  if (
    !Number.isSafeInteger(input.cityTiles) ||
    input.cityTiles < 0 ||
    !Number.isSafeInteger(input.playerTiles) ||
    input.playerTiles < 0 ||
    !Number.isSafeInteger(input.additionalTiles) ||
    input.additionalTiles < 0
  ) {
    throw new RangeError('Os limites de tiles exigem quantidades inteiras não negativas.');
  }
  if (input.cityTiles + input.additionalTiles > MAX_CITY_OWNED_TILES) {
    return 'city_tile_limit';
  }
  if (input.playerTiles + input.additionalTiles > MAX_PLAYER_OWNED_TILES) {
    return 'world_tile_limit';
  }
  return null;
}
