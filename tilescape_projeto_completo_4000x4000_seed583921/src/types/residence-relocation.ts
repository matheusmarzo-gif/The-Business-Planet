import {
  RESIDENCES,
  type ResidenceType,
  WORKER_SEARCH_RADIUS,
} from './residence.js';

export const RESIDENCE_APPEAL_RADIUS = 10;
export const LOW_PATRIMONY_APPEAL_THRESHOLD = 500_000;
export const LOW_PATRIMONY_CONSTRUCTION_APPEAL_BONUS = 80;

export interface ResidenceAppealCandidate {
  id: string;
  cityId: string;
  type: ResidenceType;
  x: number;
  y: number;
  occupants: number;
  employed: number;
  capacity: number;
  salaryAverage: number;
  cityAverageSalary: number;
  ownerPatrimony: number;
  constructionAppeal: number;
}

export interface ResidenceEmploymentOffer {
  cityId: string;
  type: ResidenceType;
  x: number;
  y: number;
  wage: number;
  vacancies: number;
}

export type ResidenceIncomeAppealCandidate =
  Omit<ResidenceAppealCandidate, 'cityAverageSalary'>;

export interface ResidenceBenefitTarget extends ResidenceIncomeAppealCandidate {
  rent: number;
  monthlyProductsCost: number;
  dailyIncome: number;
}

export interface ResidenceAppealValues {
  employabilityAppeal: number;
  regionalAppeal: number;
  constructionAppeal: number;
  internalAppeal: number;
}

function getResidenceCityIncomeTotals(
  residences: readonly ResidenceIncomeAppealCandidate[],
): Map<string, { payroll: number; employees: number }> {
  const cityTotals = new Map<string, { payroll: number; employees: number }>();
  for (const residence of residences) {
    const totals = cityTotals.get(residence.cityId) ?? { payroll: 0, employees: 0 };
    const employed = Math.max(0, residence.employed);
    totals.payroll += Math.max(0, residence.salaryAverage) * employed;
    totals.employees += employed;
    cityTotals.set(residence.cityId, totals);
  }
  return cityTotals;
}

export function calculateResidenceAppealsFromIncome(
  residences: ResidenceIncomeAppealCandidate[],
  employmentOffers: readonly ResidenceEmploymentOffer[] = [],
): Map<string, ResidenceAppealValues> {
  const cityTotals = getResidenceCityIncomeTotals(residences);
  return calculateResidenceAppeals(
    residences.map((residence) => {
      const totals = cityTotals.get(residence.cityId);
      return {
        ...residence,
        cityAverageSalary: totals && totals.employees > 0
          ? totals.payroll / totals.employees
          : 0,
      };
    }),
    employmentOffers,
  );
}

export function calculateResidenceAppeals(
  residences: ResidenceAppealCandidate[],
  employmentOffers: readonly ResidenceEmploymentOffer[] = [],
): Map<string, ResidenceAppealValues> {
  const employabilityAppeals = new Map(
    residences.map((residence) => [
      residence.id,
      residence.cityAverageSalary > 0
        ? getResidenceEmployabilitySalary(residence, employmentOffers) /
          residence.cityAverageSalary
        : 0,
    ]),
  );
  const cells = new Map<string, ResidenceAppealCandidate[]>();
  const cellKey = (cityId: string, cellX: number, cellY: number) =>
    `${cityId}:${cellX}:${cellY}`;
  for (const residence of residences) {
    const key = cellKey(
      residence.cityId,
      Math.floor(residence.x / RESIDENCE_APPEAL_RADIUS),
      Math.floor(residence.y / RESIDENCE_APPEAL_RADIUS),
    );
    const cell = cells.get(key) ?? [];
    cell.push(residence);
    cells.set(key, cell);
  }
  return new Map(
    residences.map((residence) => {
      const cellX = Math.floor(residence.x / RESIDENCE_APPEAL_RADIUS);
      const cellY = Math.floor(residence.y / RESIDENCE_APPEAL_RADIUS);
      const nearbyAppeals: ResidenceAppealCandidate[] = [];
      for (let dx = -1; dx <= 1; dx += 1) {
        for (let dy = -1; dy <= 1; dy += 1) {
          for (const neighbor of cells.get(cellKey(residence.cityId, cellX + dx, cellY + dy)) ?? []) {
            const distanceX = neighbor.x - residence.x;
            const distanceY = neighbor.y - residence.y;
            if (distanceX ** 2 + distanceY ** 2 <= RESIDENCE_APPEAL_RADIUS ** 2) {
              nearbyAppeals.push(neighbor);
            }
          }
        }
      }
      const regionalAppeal = nearbyAppeals.reduce(
        (total, neighbor) => total + (employabilityAppeals.get(neighbor.id) ?? 0),
        0,
      ) / nearbyAppeals.length;
      const constructionAppeal = residence.constructionAppeal +
        (residence.ownerPatrimony < LOW_PATRIMONY_APPEAL_THRESHOLD
          ? LOW_PATRIMONY_CONSTRUCTION_APPEAL_BONUS
          : 0);
      const internalAppeal = Math.max(10, constructionAppeal * regionalAppeal);
      return [
        residence.id,
        {
          employabilityAppeal: employabilityAppeals.get(residence.id) ?? 0,
          regionalAppeal,
          constructionAppeal,
          internalAppeal,
        },
      ];
    }),
  );
}

function getResidenceEmployabilitySalary(
  residence: ResidenceAppealCandidate,
  employmentOffers: readonly ResidenceEmploymentOffer[],
): number {
  if (
    residence.occupants > 2 &&
    residence.employed * 2 >= residence.occupants
  ) {
    return residence.salaryAverage;
  }

  const residenceDefinition = RESIDENCES[residence.type];
  const residenceCenterX = residence.x + residenceDefinition.width / 2;
  const residenceCenterY = residence.y + residenceDefinition.height / 2;
  let vacancies = 0;
  let weightedVacancies = 0;
  let weightedWage = 0;
  for (const offer of employmentOffers) {
    const offerDefinition = RESIDENCES[offer.type];
    const distance = Math.hypot(
      offer.x + offerDefinition.width / 2 - residenceCenterX,
      offer.y + offerDefinition.height / 2 - residenceCenterY,
    );
    if (
      offer.cityId !== residence.cityId ||
      offer.vacancies <= 0 ||
      distance > WORKER_SEARCH_RADIUS
    ) {
      continue;
    }
    const distanceWeight = distance <= 10 ? 2 : distance <= 30 ? 1.5 : 1;
    const offerWeight = offer.vacancies * distanceWeight;
    vacancies += offer.vacancies;
    weightedVacancies += offerWeight;
    weightedWage += offer.wage * offerWeight;
  }

  return vacancies >= residence.capacity && vacancies > 0
    ? weightedWage / weightedVacancies
    : residence.salaryAverage;
}

export interface ResidenceRelocationCandidate {
  id: string;
  cityId: string;
  type: ResidenceType;
  rent: number;
  occupants: number;
  capacity: number;
  monthlyCost: number;
  dailyIncome: number;
  internalAppeal: number;
}

export interface ResidenceRelocation {
  sourceId: string;
  destinationId: string;
  quantity: number;
  associatedSource: number;
  associatedDestination: number;
}

export interface ResidencePopulationAllocationCandidate {
  id: string;
  cityId: string;
  capacity: number;
  occupants: number;
  associatedBenefit: number;
}

export function allocateResidentsByAssociatedBenefit(
  residences: readonly ResidencePopulationAllocationCandidate[],
): Map<string, number> {
  const targets = new Map(residences.map((residence) => [residence.id, residence.occupants]));
  const residencesByCity = new Map<string, ResidencePopulationAllocationCandidate[]>();
  for (const residence of residences) {
    if (
      !Number.isSafeInteger(residence.capacity) ||
      residence.capacity < 0 ||
      !Number.isSafeInteger(residence.occupants) ||
      residence.occupants < 0 ||
      !Number.isFinite(residence.associatedBenefit) ||
      residence.associatedBenefit < 0
    ) {
      throw new RangeError('Os dados usados para alocar moradores são inválidos.');
    }
    const homes = residencesByCity.get(residence.cityId) ?? [];
    homes.push(residence);
    residencesByCity.set(residence.cityId, homes);
  }

  for (const homes of residencesByCity.values()) {
    const totalPopulation = homes.reduce((total, home) => total + home.occupants, 0);
    const totalCapacity = homes.reduce((total, home) => total + home.capacity, 0);
    if (totalPopulation <= 0 || totalPopulation >= totalCapacity) continue;

    const benefitThreshold =
      homes.reduce(
        (total, home) => total + home.capacity * home.associatedBenefit,
        0,
      ) / totalPopulation;
    let assigned = 0;
    for (const home of homes) {
      const occupants =
        home.associatedBenefit > benefitThreshold
          ? home.capacity
          : benefitThreshold > 0
            ? Math.floor((home.capacity * home.associatedBenefit) / benefitThreshold)
            : 0;
      targets.set(home.id, occupants);
      assigned += occupants;
    }

    if (assigned > totalPopulation) {
      let excess = assigned - totalPopulation;
      const leastBeneficialFirst = [...homes].sort(
        (first, second) =>
          first.associatedBenefit - second.associatedBenefit ||
          first.id.localeCompare(second.id),
      );
      for (const home of leastBeneficialFirst) {
        if (excess <= 0) break;
        const reduction = Math.min(targets.get(home.id) ?? 0, excess);
        targets.set(home.id, (targets.get(home.id) ?? 0) - reduction);
        excess -= reduction;
      }
      assigned = totalPopulation;
    }

    let remaining = totalPopulation - assigned;
    const mostBeneficialFirst = [...homes].sort(
      (first, second) =>
        second.associatedBenefit - first.associatedBenefit ||
        first.id.localeCompare(second.id),
    );
    for (const home of mostBeneficialFirst) {
      if (remaining <= 0) break;
      const freeCapacity = home.capacity - (targets.get(home.id) ?? 0);
      const addition = Math.min(freeCapacity, remaining);
      targets.set(home.id, (targets.get(home.id) ?? 0) + addition);
      remaining -= addition;
    }
  }

  return targets;
}

export interface ResidenceBenefitCalculation {
  monthlyCost: number;
  errorBenefit: number;
  idealBenefit: number;
  associatedBenefit: number;
  employabilityAppeal: number;
  regionalAppeal: number;
  constructionAppeal: number;
  internalAppeal: number;
  productContributions: { productId: string; contribution: number }[];
}

export function getResidenceBenefitIncome(
  occupants: number,
  residenceAverageIncome: number,
  cityAverageIncome: number,
): number {
  return occupants > 0 ? residenceAverageIncome : cityAverageIncome;
}

export function calculateResidenceBenefit(input: {
  rent: number;
  monthlyCost: number;
  dailyIncome: number;
  employabilityAppeal: number;
  regionalAppeal: number;
  constructionAppeal: number;
}): ResidenceBenefitCalculation {
  const {
    rent,
    monthlyCost,
    dailyIncome,
    employabilityAppeal,
    regionalAppeal,
    constructionAppeal,
  } = input;
  const internalAppeal = Math.max(10, constructionAppeal * regionalAppeal);
  const appealValues = {
    employabilityAppeal,
    regionalAppeal,
    constructionAppeal,
    internalAppeal,
  };
  if (!Number.isFinite(monthlyCost) || monthlyCost <= 0 || !Number.isFinite(dailyIncome)) {
    return {
      monthlyCost,
      errorBenefit: 0,
      idealBenefit: 0,
      associatedBenefit: 0,
      ...appealValues,
      productContributions: [],
    };
  }

  const weight = (1 - rent / monthlyCost) ** 4;
  const adjustment = (0.8 ** weight - 1) * Math.max(0, dailyIncome);
  const errorBase = Math.max(0, (dailyIncome - rent - adjustment) / monthlyCost);
  const idealBase = Math.max(0, (dailyIncome - 0.5) / monthlyCost);
  const errorBenefit = Math.max(0, internalAppeal / 50) * errorBase ** 1.25;
  const idealBenefit = idealBase ** 1.25;
  const associatedBenefit =
    idealBenefit <= 0 || errorBenefit <= 0 ? 0 : (errorBenefit / idealBenefit) ** 1.2;
  return {
    monthlyCost,
    errorBenefit,
    idealBenefit,
    associatedBenefit,
    ...appealValues,
    productContributions: [],
  };
}

export function calculateResidenceBenefits(
  residences: ResidenceIncomeAppealCandidate[],
  employmentOffers: readonly ResidenceEmploymentOffer[],
  targets: readonly ResidenceBenefitTarget[],
): Map<string, ResidenceBenefitCalculation> {
  const appeals = calculateResidenceAppealsFromIncome(residences, employmentOffers);
  const cityIncomeTotals = getResidenceCityIncomeTotals(residences);
  const benefits = new Map<string, ResidenceBenefitCalculation>();
  for (const target of targets) {
    const appeal = appeals.get(target.id);
    if (!appeal) {
      throw new RangeError(`Não foi possível calcular os apreços da residência ${target.id}.`);
    }
    const cityTotals = cityIncomeTotals.get(target.cityId);
    const cityAverageIncome = cityTotals && cityTotals.employees > 0
      ? cityTotals.payroll / cityTotals.employees
      : 0;
    benefits.set(target.id, calculateResidenceBenefit({
      rent: target.rent,
      monthlyCost: target.rent + target.monthlyProductsCost,
      dailyIncome: getResidenceBenefitIncome(
        target.occupants,
        target.dailyIncome,
        cityAverageIncome,
      ),
      ...appeal,
    }));
  }
  return benefits;
}

export function getAssociatedResidenceBenefit(input: {
  rent: number;
  monthlyCost: number;
  dailyIncome: number;
  internalAppeal: number;
}): number {
  return calculateResidenceBenefit({
    ...input,
    employabilityAppeal: 0,
    regionalAppeal: 1,
    constructionAppeal: input.internalAppeal,
  }).associatedBenefit;
}

export function planResidenceRelocations(
  residences: ResidenceRelocationCandidate[],
  sourceResidenceId?: string,
): ResidenceRelocation[] {
  const sourceCityId = sourceResidenceId === undefined
    ? undefined
    : residences.find((residence) => residence.id === sourceResidenceId)?.cityId;
  if (sourceResidenceId !== undefined && sourceCityId === undefined) return [];

  const candidates = residences
    .filter((residence) => sourceCityId === undefined || residence.cityId === sourceCityId)
    .map((residence) => ({
      ...residence,
      associatedBenefit: getAssociatedResidenceBenefit({
        rent: residence.rent,
        monthlyCost: residence.monthlyCost,
        dailyIncome: residence.dailyIncome,
        internalAppeal: residence.internalAppeal,
      }),
    }));
  const targetOccupants = allocateResidentsByAssociatedBenefit(candidates);
  const donors = candidates
    .filter((residence) => residence.occupants > (targetOccupants.get(residence.id) ?? 0))
    .map((residence) => ({
      ...residence,
      remaining: residence.occupants - (targetOccupants.get(residence.id) ?? 0),
    }))
    .sort(
      (first, second) =>
        first.associatedBenefit - second.associatedBenefit ||
        first.id.localeCompare(second.id),
    );
  const destinations = candidates
    .filter((residence) => residence.occupants < (targetOccupants.get(residence.id) ?? 0))
    .map((residence) => ({
      ...residence,
      remaining: (targetOccupants.get(residence.id) ?? 0) - residence.occupants,
    }))
    .sort(
      (first, second) =>
        second.associatedBenefit - first.associatedBenefit ||
        first.id.localeCompare(second.id),
    );
  const relocations: ResidenceRelocation[] = [];
  let destinationIndex = 0;
  for (const source of donors) {
    while (source.remaining > 0 && destinationIndex < destinations.length) {
      const destination = destinations[destinationIndex];
      const quantity = Math.min(source.remaining, destination.remaining);
      if (quantity <= 0) {
        destinationIndex += 1;
        continue;
      }
      relocations.push({
        sourceId: source.id,
        destinationId: destination.id,
        quantity,
        associatedSource: source.associatedBenefit,
        associatedDestination: destination.associatedBenefit,
      });
      source.remaining -= quantity;
      destination.remaining -= quantity;
      if (destination.remaining === 0) destinationIndex += 1;
    }
  }
  return relocations;
}
