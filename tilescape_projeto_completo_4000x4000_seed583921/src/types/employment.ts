import type { ResidenceType, ResidentialBuildingStatus } from './residence.js';
import {
  DEFAULT_MIN_WORKER_TECHNIQUE,
  getResidenceDefinition,
  isWithinWorkerSearchRadius,
  MAX_WORKER_TECHNIQUE,
  MIN_WORKER_TECHNIQUE,
  MIN_WORK_HOURS,
  MAX_WORK_HOURS,
  MAX_CONSTRUCTION_WORKERS,
  MAX_WORK_POINTS_TARGET,
  WORKER_SEARCH_RADIUS,
} from './residence.js';
import { roundCurrency } from './currency.js';
import { GAME_RULES } from '../generated/gameConfig.js';

const EXTRAORDINARY_SCHOOL_BENEFIT_MULTIPLIER = 5;
export const CONSTRUCTION_WORK_PERIOD_HOURS = 6;
const CONSTRUCTION_WORK_PERIODS_PER_DAY = 24 / CONSTRUCTION_WORK_PERIOD_HOURS;
export const CONSTRUCTION_PAYROLL_INSTALLMENTS_PER_DAY = 4;
export const TEMPORARY_WORKER_NEW_PLAYER_PATRIMONY_LIMIT = 500_000;

export function isEligibleForTemporaryWorkers(totalPatrimony: number): boolean {
  if (!Number.isFinite(totalPatrimony)) {
    throw new RangeError('O patrimônio total para a elegibilidade temporária é inválido.');
  }
  return totalPatrimony < TEMPORARY_WORKER_NEW_PLAYER_PATRIMONY_LIMIT;
}

export interface SameOwnerWorkBenefitTier {
  multiplier: number;
  patrimonyRange: string;
}

export function getSameOwnerWorkBenefitTier(
  totalPatrimony: number,
): SameOwnerWorkBenefitTier {
  if (!Number.isFinite(totalPatrimony)) {
    throw new RangeError('O patrimônio total para o benefício de emprego é inválido.');
  }
  if (totalPatrimony <= 1_000_000) {
    return { multiplier: 5, patrimonyRange: 'Até C$ 1.000.000' };
  }
  if (totalPatrimony <= 3_000_000) {
    return {
      multiplier: 4,
      patrimonyRange: 'Acima de C$ 1.000.000 até C$ 3.000.000',
    };
  }
  if (totalPatrimony <= 9_000_000) {
    return {
      multiplier: 3,
      patrimonyRange: 'Acima de C$ 3.000.000 até C$ 9.000.000',
    };
  }
  if (totalPatrimony <= 27_000_000) {
    return {
      multiplier: 2,
      patrimonyRange: 'Acima de C$ 9.000.000 até C$ 27.000.000',
    };
  }
  return { multiplier: 1.2, patrimonyRange: 'Acima de C$ 27.000.000' };
}

export interface EmploymentResidence {
  id: string;
  ownerId?: string;
  ownerPatrimony?: number;
  cityId: string;
  type: ResidenceType;
  x: number;
  y: number;
  occupants: number;
  availableWorkers?: number;
  wellbeing: number;
  internalAppeal: number;
  technique: number;
  qualification?: number;
  assignmentResidenceId?: string;
  workerId?: string;
  temporaryCityId?: string;
  temporaryEligiblePlayerIds?: ReadonlySet<string>;
}

export function getFixedResidentWorkplaceIds(
  residences: readonly Pick<EmploymentResidence, 'id' | 'type'>[],
): Set<string> {
  return new Set(
    residences
      .filter(({ type }) => getResidenceDefinition(type)?.fixedResidentWorkers === true)
      .map(({ id }) => id),
  );
}

export interface EmploymentWorkplace {
  id: string;
  ownerId?: string;
  cityId: string;
  type: ResidenceType;
  x: number;
  y: number;
  wage: number;
  workHoursPerDay: number;
  desiredWorkers: number;
  minimumWorkerTechnique?: number;
  minimumWorkerQualification?: number;
  status?: ResidentialBuildingStatus;
}

export interface WorkerAllocationOptions {
  respectWorkerSearchRadius?: boolean;
}

export interface EmploymentWageOffer {
  cityId: string;
  type: ResidenceType;
  x: number;
  y: number;
  wage: number;
  vacancies: number;
}

export interface EmploymentSummaryWorkplace {
  type: ResidenceType;
  wage: number;
  desiredWorkers: number;
  status: 'under_construction' | 'completed';
  employed: number;
  minimumWorkerTechnique?: number;
  active?: boolean;
}

export interface EmploymentSummary {
  employed: number;
  jobOffers: number;
  averageWage: number;
}

export interface FixedResidentEmploymentResidence {
  type: ResidenceType;
  status: ResidentialBuildingStatus;
  active: boolean;
  occupants: number;
}

export function getFixedResidentEmployeeCount(
  residences: readonly FixedResidentEmploymentResidence[],
): number {
  let employees = 0;
  for (const residence of residences) {
    if (!Number.isSafeInteger(residence.occupants) || residence.occupants < 0) {
      throw new RangeError('A quantidade de moradores empregados é inválida.');
    }
    if (
      residence.active &&
      residence.status === 'completed' &&
      getResidenceDefinition(residence.type)?.fixedResidentWorkers === true
    ) {
      employees += residence.occupants;
    }
  }
  if (!Number.isSafeInteger(employees)) {
    throw new RangeError('A quantidade de moradores empregados excede o intervalo seguro.');
  }
  return employees;
}

export interface ResidentJobAssignment {
  workplaceId: string;
  residenceId: string;
  count: number;
  workerId?: string;
}

export interface TemporaryWorkerAssignment {
  workplaceId: string;
  residenceId: null;
  temporaryCityId: string;
  temporaryWorkerTechnique: number;
  temporaryWorkerQualification: number;
  count: number;
}

export type JobAssignment = ResidentJobAssignment | TemporaryWorkerAssignment;

export interface TemporaryWorkerProfile {
  count: number;
  technique: number;
  qualification: number;
}

export interface TemporaryWorkerAverages {
  technique: number;
  qualification: number;
}

export function getTemporaryWorkerPoolSize(newPlayerCount: number): number {
  if (!Number.isSafeInteger(newPlayerCount) || newPlayerCount < 0) {
    throw new RangeError('A quantidade de novos jogadores precisa ser não negativa.');
  }
  const poolSize = 100 + 10 * newPlayerCount;
  if (!Number.isSafeInteger(poolSize)) {
    throw new RangeError('O tamanho do pool temporário excede o intervalo seguro.');
  }
  return poolSize;
}

export function getTemporaryWorkerAverages(
  profiles: readonly TemporaryWorkerProfile[],
): TemporaryWorkerAverages {
  let totalWorkers = 0;
  let techniqueTotal = 0;
  let qualificationTotal = 0;
  for (const profile of profiles) {
    if (
      !Number.isSafeInteger(profile.count) ||
      profile.count <= 0 ||
      !Number.isFinite(profile.technique) ||
      profile.technique < MIN_WORKER_TECHNIQUE ||
      profile.technique > MAX_WORKER_TECHNIQUE ||
      !Number.isFinite(profile.qualification) ||
      profile.qualification < 0
    ) {
      throw new RangeError('O perfil de um trabalhador temporário é inválido.');
    }
    totalWorkers += profile.count;
    techniqueTotal += profile.count * profile.technique;
    qualificationTotal += profile.count * profile.qualification;
  }
  if (!Number.isSafeInteger(totalWorkers)) {
    throw new RangeError('A população ativa da cidade excede o intervalo seguro.');
  }
  return totalWorkers > 0
    ? {
        technique: techniqueTotal / totalWorkers,
        qualification: qualificationTotal / totalWorkers,
      }
    : { technique: DEFAULT_MIN_WORKER_TECHNIQUE, qualification: 0 };
}

export function getHoursFactor(hours: number): number {
  const { optimalHours, deviationScaleHours, penalty } = GAME_RULES.work.hoursFactor;
  const deviation = (hours - optimalHours) / deviationScaleHours;
  return 1 - penalty * deviation * deviation;
}

export function getRestFactor(hours: number): number {
  const {
    shortDayHours,
    standardDayHours,
    longDayHours,
    shortDayValue,
    standardDayValue,
    longDayValue,
  } = GAME_RULES.work.restFactor;
  return hours <= standardDayHours
    ? shortDayValue -
        ((shortDayValue - standardDayValue) * (hours - shortDayHours)) /
          (standardDayHours - shortDayHours)
    : standardDayValue -
        ((standardDayValue - longDayValue) * (hours - standardDayHours)) /
          (longDayHours - standardDayHours);
}

export const WORK_POINTS_RATE = GAME_RULES.work.workPointsPerHour;
// Work Points diários por funcionário; técnica 10 preserva o rendimento-base.
export function getDailyWorkPoints(hours: number, health: number, technique = 10): number {
  const { health: healthScale } = GAME_RULES.work.residentStats;
  return (
    WORK_POINTS_RATE *
    hours *
    (health / healthScale) *
    (technique / 10) *
    getRestFactor(hours)
  );
}

export function getImmediateConstructionHireCount(
  unemployedWorkersInDailyPool: number,
  hiredToday: number,
  offeredWage: number,
  regionalAverageOfferedWage: number,
  vacancies: number,
): number {
  if (
    !Number.isSafeInteger(unemployedWorkersInDailyPool) ||
    unemployedWorkersInDailyPool < 0 ||
    !Number.isSafeInteger(hiredToday) ||
    hiredToday < 0 ||
    !Number.isFinite(offeredWage) ||
    offeredWage < 0 ||
    !Number.isFinite(regionalAverageOfferedWage) ||
    regionalAverageOfferedWage < 0 ||
    !Number.isSafeInteger(vacancies) ||
    vacancies < 0
  ) {
    throw new RangeError('Os dados usados para a contratação imediata são inválidos.');
  }
  if (vacancies === 0 || offeredWage === 0) return 0;
  const wageShare = regionalAverageOfferedWage === 0
    ? 1
    : Math.min(1, offeredWage / regionalAverageOfferedWage);
  const eligibleWorkers = Math.floor(unemployedWorkersInDailyPool * wageShare);
  return Math.min(vacancies, Math.max(0, eligibleWorkers - hiredToday));
}

export function getWeightedAverageOfferedWage(
  workplace: Pick<EmploymentWorkplace, 'cityId' | 'type' | 'x' | 'y'>,
  offers: readonly EmploymentWageOffer[],
): number {
  const workplaceDefinition = getResidenceDefinition(workplace.type);
  if (!workplaceDefinition) {
    throw new RangeError('O tipo de construção usado para calcular o salário médio é inválido.');
  }
  const workplaceCenterX = workplace.x + workplaceDefinition.width / 2;
  const workplaceCenterY = workplace.y + workplaceDefinition.height / 2;
  let totalWeight = 0;
  let weightedWage = 0;
  for (const offer of offers) {
    if (
      !Number.isFinite(offer.x) ||
      !Number.isFinite(offer.y) ||
      !Number.isFinite(offer.wage) ||
      offer.wage < 0 ||
      !Number.isSafeInteger(offer.vacancies) ||
      offer.vacancies < 0
    ) {
      throw new RangeError('Uma oferta de trabalho usada no salário médio é inválida.');
    }
    if (offer.cityId !== workplace.cityId || offer.vacancies === 0) continue;
    const definition = getResidenceDefinition(offer.type);
    if (!definition) {
      throw new RangeError('O tipo de oferta usado para calcular o salário médio é inválido.');
    }
    const distance = Math.hypot(
      offer.x + definition.width / 2 - workplaceCenterX,
      offer.y + definition.height / 2 - workplaceCenterY,
    );
    if (distance > WORKER_SEARCH_RADIUS) continue;
    const distanceWeight = distance <= 10 ? 2 : distance <= 30 ? 1.5 : 1;
    const weight = offer.vacancies * distanceWeight;
    totalWeight += weight;
    weightedWage += offer.wage * weight;
  }
  return totalWeight > 0 ? weightedWage / totalWeight : 0;
}

export function getWorkersForWorkPoints(
  workPointsPerDay: number,
  hours: number,
  technique: number,
  maximumWorkers: number,
): number {
  if (
    !Number.isSafeInteger(workPointsPerDay) ||
    workPointsPerDay < 0 ||
    workPointsPerDay > MAX_WORK_POINTS_TARGET ||
    !Number.isInteger(hours) ||
    hours < MIN_WORK_HOURS ||
    hours > MAX_WORK_HOURS ||
    !Number.isInteger(maximumWorkers) ||
    maximumWorkers < 0 ||
    !Number.isFinite(technique) ||
    technique < MIN_WORKER_TECHNIQUE ||
    technique > MAX_WORKER_TECHNIQUE
  ) {
    throw new RangeError('A meta de Work Points ou a produtividade é inválida.');
  }
  if (workPointsPerDay === 0 || maximumWorkers === 0) return 0;
  const pointsPerWorker = getDailyWorkPoints(hours, 100, technique);
  if (!Number.isFinite(pointsPerWorker) || pointsPerWorker <= 0) {
    throw new RangeError('A produtividade diária por funcionário precisa ser positiva.');
  }
  return Math.min(maximumWorkers, Math.ceil(workPointsPerDay / pointsPerWorker));
}

export function getWarehouseMaximumWorkPointsTarget(
  latestDayDemand: number,
  monthAverageDemand: number,
  latestDayWorkPoints: number,
  previousTarget: number,
): number {
  if (
    !Number.isFinite(latestDayDemand) ||
    latestDayDemand < 0 ||
    !Number.isFinite(monthAverageDemand) ||
    monthAverageDemand < 0 ||
    !Number.isFinite(latestDayWorkPoints) ||
    latestDayWorkPoints < 0 ||
    !Number.isSafeInteger(previousTarget) ||
    previousTarget < 0 ||
    previousTarget > MAX_WORK_POINTS_TARGET
  ) {
    throw new RangeError('A demanda ou a geração observada do armazém é inválida.');
  }
  const referenceDemand = Math.max(latestDayDemand, monthAverageDemand);
  const demandTarget = Math.max(100, Math.ceil(referenceDemand * 1.1));
  const isNearExhaustion =
    latestDayWorkPoints > 0 &&
    latestDayDemand >= latestDayWorkPoints * 0.95 &&
    latestDayDemand <=
      latestDayWorkPoints + Math.max(1e-9, latestDayWorkPoints * 1e-9);
  const saturationTarget = isNearExhaustion
    ? latestDayWorkPoints > previousTarget
      ? Math.ceil(latestDayWorkPoints * 1.1)
      : previousTarget
    : 0;
  return Math.min(
    MAX_WORK_POINTS_TARGET,
    Math.max(demandTarget, saturationTarget),
  );
}

export function getTechniqueAdjustedWage(
  rate: number,
  technique: number,
  minimumWage: number,
): number {
  if (
    !Number.isFinite(rate) ||
    rate < 0 ||
    !Number.isFinite(technique) ||
    technique < MIN_WORKER_TECHNIQUE ||
    technique > MAX_WORKER_TECHNIQUE ||
    !Number.isFinite(minimumWage) ||
    minimumWage < 0
  ) {
    throw new RangeError('A taxa salarial, a técnica ou o piso salarial é inválido.');
  }
  return roundCurrency(Math.max(minimumWage, rate * technique));
}

export function getAverageWorkerTechnique(
  workers: readonly { technique: number; count: number }[],
): number | null {
  let totalWorkers = 0;
  let weightedTechnique = 0;
  for (const worker of workers) {
    if (
      !Number.isFinite(worker.technique) ||
      worker.technique < MIN_WORKER_TECHNIQUE ||
      worker.technique > MAX_WORKER_TECHNIQUE ||
      !Number.isInteger(worker.count) ||
      worker.count < 0
    ) {
      throw new RangeError('A técnica ou a quantidade de trabalhadores é inválida.');
    }
    totalWorkers += worker.count;
    weightedTechnique += worker.technique * worker.count;
  }
  return totalWorkers > 0 ? weightedTechnique / totalWorkers : null;
}

export function getWorkBenefit(
  openJobs: number,
  wage: number,
  hours: number,
  distance = 0,
): number {
  if (!Number.isFinite(distance) || distance < 0) {
    throw new RangeError('A distância até o trabalho precisa ser não negativa.');
  }
  const factor = getHoursFactor(hours);
  const { radiusTiles } = GAME_RULES.work.distanceFactor;
  const distanceFactor = radiusTiles / (radiusTiles + distance);
  const offerSizeMultiplier =
    openJobs <= 4 ? 5 :
    openJobs <= 10 ? 3 :
    openJobs <= 20 ? 2 :
    openJobs <= 40 ? 1 :
    openJobs <= 100 ? 0.9 :
    openJobs <= 300 ? 0.8 : 0.7;
  return (
    (openJobs * factor ** GAME_RULES.work.hoursFactor.benefitExponent * wage * distanceFactor) /
    hours *
    offerSizeMultiplier
  );
}

export function getMaxDesiredWorkers(
  type: string,
  status: ResidentialBuildingStatus = 'completed',
): number {
  if (status === 'under_construction') return MAX_CONSTRUCTION_WORKERS;
  return getResidenceDefinition(type)?.maxWorkers ?? 0;
}

export function getInitialDesiredWorkers(
  type: ResidenceType,
  status: ResidentialBuildingStatus,
  desiredWorkersOverride?: number,
): number {
  const definition = getResidenceDefinition(type);
  if (!definition) throw new RangeError(`Tipo de construção inválido: ${type}`);
  if (desiredWorkersOverride !== undefined) {
    if (
      !Number.isSafeInteger(desiredWorkersOverride) ||
      desiredWorkersOverride < 0 ||
      desiredWorkersOverride > getMaxDesiredWorkers(type, status)
    ) {
      throw new RangeError(`A quantidade inicial de trabalhadores de ${type} é inválida.`);
    }
    return desiredWorkersOverride;
  }
  if (status === 'under_construction') return 10;
  if (type === 'warehouse') return 4;
  return definition.kind === 'shop' ? definition.maxWorkers : 0;
}

export function getConstructionPayrollInstallment(
  dailyAmount: number,
  installmentIndex: number,
): number {
  if (!Number.isFinite(dailyAmount) || dailyAmount < 0) {
    throw new RangeError('O total diário da folha de construção é inválido.');
  }
  if (
    !Number.isSafeInteger(installmentIndex) ||
    installmentIndex < 0 ||
    installmentIndex >= CONSTRUCTION_PAYROLL_INSTALLMENTS_PER_DAY
  ) {
    throw new RangeError('O intervalo da folha de construção é inválido.');
  }
  const roundedDailyAmount = roundCurrency(dailyAmount);
  const regularInstallment = roundCurrency(
    roundedDailyAmount / CONSTRUCTION_PAYROLL_INSTALLMENTS_PER_DAY,
  );
  return installmentIndex === CONSTRUCTION_PAYROLL_INSTALLMENTS_PER_DAY - 1
    ? roundCurrency(
        roundedDailyAmount -
          regularInstallment * (CONSTRUCTION_PAYROLL_INSTALLMENTS_PER_DAY - 1),
      )
    : regularInstallment;
}

export function getEmploymentSummary(
  workplaces: EmploymentSummaryWorkplace[],
  maximumWorkerTechnique?: number,
): EmploymentSummary {
  if (
    maximumWorkerTechnique !== undefined &&
    (!Number.isFinite(maximumWorkerTechnique) ||
      maximumWorkerTechnique < MIN_WORKER_TECHNIQUE ||
      maximumWorkerTechnique > MAX_WORKER_TECHNIQUE)
  ) {
    throw new RangeError('A técnica média da cidade é inválida.');
  }

  let employed = 0;
  let jobOffers = 0;
  let wageTotal = 0;

  for (const workplace of workplaces) {
    const minimumWorkerTechnique =
      workplace.minimumWorkerTechnique ?? DEFAULT_MIN_WORKER_TECHNIQUE;
    if (
      !Number.isFinite(minimumWorkerTechnique) ||
      minimumWorkerTechnique < MIN_WORKER_TECHNIQUE ||
      minimumWorkerTechnique > MAX_WORKER_TECHNIQUE
    ) {
      throw new RangeError('A técnica mínima do local de trabalho é inválida.');
    }
    if (workplace.active === false) continue;
    const definition = getResidenceDefinition(workplace.type);
    if (!definition) continue;
    if (definition.kind === 'residence' && workplace.status !== 'under_construction') continue;

    const workplaceEmployees = Math.max(0, workplace.employed);
    employed += workplaceEmployees;
    wageTotal += workplaceEmployees * workplace.wage;

    const desired = Math.min(
      workplace.desiredWorkers,
      getMaxDesiredWorkers(workplace.type, workplace.status),
    );
    if (
      maximumWorkerTechnique === undefined ||
      minimumWorkerTechnique <= maximumWorkerTechnique
    ) {
      jobOffers += Math.max(0, desired - workplaceEmployees);
    }
  }

  return {
    employed,
    jobOffers,
    averageWage: employed > 0 ? wageTotal / employed : 0,
  };
}

/**
 * Individual candidates are ordered by qualification; aggregate residences are
 * ordered by internal appeal, wellbeing, then id. Remaining vacancies update
 * after each residence, with largest remainders distributing integer shares.
 */
function allocateWorkersInternal(
  residences: EmploymentResidence[],
  workplaces: EmploymentWorkplace[],
  individualCandidates = false,
  options: WorkerAllocationOptions = {},
): JobAssignment[] {
  const openJobs = new Map<string, number>();
  for (const workplace of workplaces) {
    const jobs = Math.min(
      workplace.desiredWorkers,
      getMaxDesiredWorkers(workplace.type, workplace.status),
    );
    if (jobs > 0) openJobs.set(workplace.id, jobs);
  }

  const assignments: JobAssignment[] = [];
  const sortedResidences = [...residences].sort((a, b) =>
    individualCandidates
      ? (b.qualification ?? Number.NEGATIVE_INFINITY) -
          (a.qualification ?? Number.NEGATIVE_INFINITY) ||
        a.id.localeCompare(b.id)
      : b.internalAppeal - a.internalAppeal ||
        b.wellbeing - a.wellbeing ||
        a.id.localeCompare(b.id),
  );
  for (const residence of sortedResidences) {
    const sameOwnerBenefitMultiplier = getSameOwnerWorkBenefitTier(
      residence.ownerPatrimony ?? 0,
    ).multiplier;
    const offers = workplaces.flatMap((workplace) => {
      const vacancies = openJobs.get(workplace.id) ?? 0;
      if (
        vacancies <= 0 ||
        workplace.cityId !== residence.cityId ||
        (residence.temporaryCityId &&
          residence.temporaryEligiblePlayerIds &&
          (!workplace.ownerId ||
            !residence.temporaryEligiblePlayerIds.has(workplace.ownerId))) ||
        (
          options.respectWorkerSearchRadius !== false &&
          !residence.temporaryCityId &&
          !isWithinWorkerSearchRadius(workplace, residence)
        )
      ) return [];
      if (
        residence.technique <
        (workplace.minimumWorkerTechnique ?? DEFAULT_MIN_WORKER_TECHNIQUE)
      ) return [];
      if (
        workplace.minimumWorkerQualification !== undefined &&
        (residence.qualification ?? Number.NEGATIVE_INFINITY) <
          workplace.minimumWorkerQualification
      ) return [];
      const workplaceDefinition = getResidenceDefinition(workplace.type);
      const residenceDefinition = residence.temporaryCityId
        ? null
        : getResidenceDefinition(residence.type);
      if (!workplaceDefinition || (!residence.temporaryCityId && !residenceDefinition)) return [];
      const distance = residence.temporaryCityId
        ? 0
        : Math.hypot(
            workplace.x +
              workplaceDefinition.width / 2 -
              (residence.x + (residenceDefinition?.width ?? 0) / 2),
            workplace.y +
              workplaceDefinition.height / 2 -
              (residence.y + (residenceDefinition?.height ?? 0) / 2),
          );
      const benefitMultiplier =
        individualCandidates && workplaceDefinition.kind === 'school'
          ? EXTRAORDINARY_SCHOOL_BENEFIT_MULTIPLIER
          : residence.ownerId !== undefined && residence.ownerId === workplace.ownerId
            ? sameOwnerBenefitMultiplier
            : 1;
      return [{
        workplace,
        vacancies,
        benefit:
          getWorkBenefit(
            vacancies,
            workplace.wage,
            workplace.workHoursPerDay,
            distance,
          ) * benefitMultiplier,
      }];
    });
    const seats = Math.min(
      Math.max(
        0,
        Math.floor(residence.availableWorkers ?? residence.occupants),
      ),
      offers.reduce((total, offer) => total + offer.vacancies, 0),
    );
    if (seats === 0 || offers.length === 0) continue;

    const allocated = new Map<string, number>();
    let remainingSeats = seats;
    let remainingOffers = offers;
    while (remainingSeats > 0 && remainingOffers.length > 0) {
      const benefitTotal = remainingOffers.reduce((total, offer) => total + offer.benefit, 0);
      const useEqualShares = benefitTotal === 0;
      const weightTotal = useEqualShares ? remainingOffers.length : benefitTotal;
      const overCapacity = remainingOffers.filter((offer) => {
        const weight = useEqualShares ? 1 : offer.benefit;
        return (remainingSeats * weight) / weightTotal > offer.vacancies;
      });

      if (overCapacity.length > 0) {
        const cappedIds = new Set(overCapacity.map(({ workplace }) => workplace.id));
        for (const offer of overCapacity) {
          allocated.set(offer.workplace.id, offer.vacancies);
          remainingSeats -= offer.vacancies;
        }
        remainingOffers = remainingOffers.filter(({ workplace }) => !cappedIds.has(workplace.id));
        continue;
      }

      const shares = remainingOffers.map((offer) => {
        const weight = useEqualShares ? 1 : offer.benefit;
        const exact = (remainingSeats * weight) / weightTotal;
        const whole = Math.floor(exact);
        return { ...offer, whole, remainder: exact - whole };
      });
      let unroundedSeats = remainingSeats - shares.reduce((total, share) => total + share.whole, 0);
      shares.sort(
        (a, b) =>
          b.remainder - a.remainder ||
          a.workplace.id.localeCompare(b.workplace.id),
      );
      for (const share of shares) {
        const count = share.whole + (unroundedSeats > 0 ? 1 : 0);
        if (unroundedSeats > 0) unroundedSeats -= 1;
        if (count > 0) allocated.set(share.workplace.id, count);
      }
      remainingSeats = 0;
    }

    for (const offer of offers) {
      const hired = allocated.get(offer.workplace.id) ?? 0;
      if (hired <= 0) continue;
      openJobs.set(offer.workplace.id, offer.vacancies - hired);
      assignments.push(
        residence.temporaryCityId
          ? {
              workplaceId: offer.workplace.id,
              residenceId: null,
              temporaryCityId: residence.temporaryCityId,
              temporaryWorkerTechnique: residence.technique,
              temporaryWorkerQualification: residence.qualification ?? 0,
              count: hired,
            }
          : {
              workplaceId: offer.workplace.id,
              residenceId: residence.assignmentResidenceId ?? residence.id,
              count: hired,
              ...(residence.workerId ? { workerId: residence.workerId } : {}),
            },
      );
    }
  }
  return assignments;
}

export function allocateWorkers(
  residences: EmploymentResidence[],
  workplaces: EmploymentWorkplace[],
  options: WorkerAllocationOptions = {},
): JobAssignment[] {
  return allocateWorkersInternal(residences, workplaces, false, options);
}

export function allocateWorkersWithIndividualCandidates(
  residences: EmploymentResidence[],
  workplaces: EmploymentWorkplace[],
  individualCandidates: EmploymentResidence[],
  options: WorkerAllocationOptions = {},
): {
  individualAssignments: JobAssignment[];
  aggregateAssignments: JobAssignment[];
} {
  const { individualAssignments, aggregateAssignments } =
    allocateWorkersWithTemporaryCandidates(
      residences,
      workplaces,
      individualCandidates,
      [],
      options,
    );
  return { individualAssignments, aggregateAssignments };
}

export function allocateWorkersWithTemporaryCandidates(
  residences: EmploymentResidence[],
  workplaces: EmploymentWorkplace[],
  individualCandidates: EmploymentResidence[],
  temporaryCandidates: EmploymentResidence[],
  options: WorkerAllocationOptions = {},
): {
  individualAssignments: JobAssignment[];
  temporaryAssignments: JobAssignment[];
  aggregateAssignments: JobAssignment[];
} {
  const individualAssignments = allocateWorkersInternal(
    individualCandidates,
    workplaces,
    true,
    options,
  );
  const individualCountByResidence = new Map<string, number>();
  for (const candidate of individualCandidates) {
    const residenceId = candidate.assignmentResidenceId ?? candidate.id;
    individualCountByResidence.set(
      residenceId,
      (individualCountByResidence.get(residenceId) ?? 0) + 1,
    );
  }
  const individualHiresByWorkplace = new Map<string, number>();
  for (const assignment of individualAssignments) {
    individualHiresByWorkplace.set(
      assignment.workplaceId,
      (individualHiresByWorkplace.get(assignment.workplaceId) ?? 0) + assignment.count,
    );
  }
  const afterIndividualWorkplaces = workplaces.map((workplace) => ({
    ...workplace,
    desiredWorkers: Math.max(
      0,
      workplace.desiredWorkers - (individualHiresByWorkplace.get(workplace.id) ?? 0),
    ),
  }));
  const temporaryAssignments = allocateWorkersInternal(
    temporaryCandidates,
    afterIndividualWorkplaces,
    false,
    options,
  );
  const temporaryHiresByWorkplace = new Map<string, number>();
  for (const assignment of temporaryAssignments) {
    temporaryHiresByWorkplace.set(
      assignment.workplaceId,
      (temporaryHiresByWorkplace.get(assignment.workplaceId) ?? 0) + assignment.count,
    );
  }
  const aggregateAssignments = allocateWorkers(
    residences.map((residence) => ({
      ...residence,
      availableWorkers: Math.max(
        0,
        (residence.availableWorkers ?? residence.occupants) -
          (individualCountByResidence.get(residence.id) ?? 0),
      ),
    })),
    afterIndividualWorkplaces.map((workplace) => ({
      ...workplace,
      desiredWorkers: Math.max(
        0,
        workplace.desiredWorkers -
          (temporaryHiresByWorkplace.get(workplace.id) ?? 0),
      ),
    })),
    options,
  );
  return { individualAssignments, temporaryAssignments, aggregateAssignments };
}

export function getSecondStageEmploymentWellbeingPenalty(
  secondStageWorkers: number,
  totalEmployedWorkers: number,
): number {
  if (
    !Number.isSafeInteger(secondStageWorkers) ||
    secondStageWorkers < 0 ||
    !Number.isSafeInteger(totalEmployedWorkers) ||
    totalEmployedWorkers < 0 ||
    secondStageWorkers > totalEmployedWorkers
  ) {
    throw new RangeError('A quantidade de trabalhadores da segunda etapa é inválida.');
  }
  return totalEmployedWorkers === 0
    ? 0
    : 16 * secondStageWorkers / totalEmployedWorkers;
}

export function getPayroll(
  workplaces: { id: string; ownerId: string; wage: number }[],
  assignments: readonly {
    workplaceId: string;
    count: number;
    residenceId?: string | null;
  }[],
): Map<string, number> {
  const employed = new Map<string, number>();
  for (const { workplaceId, count } of assignments) {
    employed.set(workplaceId, (employed.get(workplaceId) ?? 0) + count);
  }
  const owed = new Map<string, number>();
  for (const workplace of workplaces) {
    const total = roundCurrency((employed.get(workplace.id) ?? 0) * workplace.wage);
    if (total > 0) {
      owed.set(workplace.ownerId, roundCurrency((owed.get(workplace.ownerId) ?? 0) + total));
    }
  }
  return owed;
}

// Salário médio dos empregados de cada residência, calculado após a alocação.
export function getAverageIncomes(
  residences: { id: string }[],
  wages: Map<string, number>,
  assignments: JobAssignment[],
): Map<string, number> {
  const totals = new Map<string, number>();
  const employees = new Map<string, number>();
  for (const { workplaceId, residenceId, count } of assignments) {
    if (residenceId === null) continue;
    totals.set(residenceId, (totals.get(residenceId) ?? 0) + count * (wages.get(workplaceId) ?? 0));
    employees.set(residenceId, (employees.get(residenceId) ?? 0) + count);
  }
  return new Map(
    residences.map((home) => {
      const count = employees.get(home.id) ?? 0;
      return [home.id, count > 0 ? (totals.get(home.id) ?? 0) / count : 0];
    }),
  );
}

// Avança uma obra com o trabalho do dia; conclui quando os Work Points chegam ao necessário.
export function advanceConstruction(
  done: number,
  needed: number,
  workers: number,
  hours: number,
  health: number,
  technique = 10,
): { done: number; completed: boolean } {
  const total = done + workers * getDailyWorkPoints(hours, health, technique);
  return { done: Math.min(total, needed), completed: total >= needed };
}

export function advanceConstructionPeriod(
  done: number,
  needed: number,
  workers: number,
  hours: number,
  health: number,
  technique = 10,
): { done: number; completed: boolean } {
  const dailyWorkPoints = getDailyWorkPoints(hours, health, technique);
  const periodWorkPoints = dailyWorkPoints / CONSTRUCTION_WORK_PERIODS_PER_DAY;
  const total = done + workers * periodWorkPoints;
  return { done: Math.min(total, needed), completed: total >= needed };
}

export function getConstructionEtaMilliseconds(
  remainingWorkPoints: number,
  workPointsPerDay: number,
  timeScale: number,
  gameTime: Date,
): number | null {
  if (
    !Number.isFinite(remainingWorkPoints) ||
    remainingWorkPoints < 0 ||
    !Number.isFinite(workPointsPerDay) ||
    workPointsPerDay < 0 ||
    !Number.isFinite(timeScale) ||
    timeScale <= 0 ||
    !Number.isFinite(gameTime.getTime())
  ) {
    throw new RangeError('Os dados usados para estimar a conclusão da obra são inválidos.');
  }
  if (remainingWorkPoints === 0) return 0;
  if (workPointsPerDay === 0) return null;

  const periodMilliseconds = CONSTRUCTION_WORK_PERIOD_HOURS * 60 * 60 * 1000;
  const periodWorkPoints = workPointsPerDay / CONSTRUCTION_WORK_PERIODS_PER_DAY;
  const periodsUntilCompletion = Math.ceil(remainingWorkPoints / periodWorkPoints);
  const elapsedPeriodMilliseconds =
    ((gameTime.getUTCHours() % CONSTRUCTION_WORK_PERIOD_HOURS) * 60 * 60 * 1000) +
    gameTime.getUTCMinutes() * 60 * 1000 +
    gameTime.getUTCSeconds() * 1000 +
    gameTime.getUTCMilliseconds();
  const timeUntilNextPeriod = periodMilliseconds - elapsedPeriodMilliseconds;
  return (
    timeUntilNextPeriod + (periodsUntilCompletion - 1) * periodMilliseconds
  ) / timeScale;
}

export function getWorkPointWorkerCount(
  status: ResidentialBuildingStatus,
  assignedWorkers: number,
  fixedResidentWorkers: boolean,
  occupants: number,
): number {
  if (status === 'under_construction') return assignedWorkers;
  return fixedResidentWorkers ? occupants : assignedWorkers;
}
