import type {
  ExtraordinaryResidentProfile,
  ResidentGroup,
} from './resident-qualification.js';

export const MUNICIPAL_ELECTION_EPOCH_YEAR = 1100;
export const MAYORAL_MANDATE_YEARS = 4;
export const MIN_CANDIDATE_CITY_PATRIMONY_SHARE = 0.25;
export const MIN_VOTER_CITY_PATRIMONY_SHARE = 0.1;
const MUNICIPALITY_ACCOUNT_ID_PREFIX = 'municipality:';

export function isMunicipalityAccountId(userId: string): boolean {
  return userId.startsWith(MUNICIPALITY_ACCOUNT_ID_PREFIX);
}

export type MunicipalElectionPhase = 'mandate' | 'candidacy' | 'voting';

export interface MunicipalElectionCycle {
  mandateStartYear: number;
  mandateYear: number;
  phase: MunicipalElectionPhase;
}

export interface MunicipalCandidateSummary {
  id: string;
  name: string;
  votes: number | null;
  registeredAt: string;
}

export interface MunicipalTaxYearSummary {
  year: number;
  total: number;
  taxpayers: number;
}

export interface MunicipalGovernance {
  currentYear: number;
  mandateStartYear: number;
  mandateYear: number;
  phase: MunicipalElectionPhase;
  mayorName: string;
  isMayor: boolean;
  canAccessMunicipalityAccount: boolean;
  cityPatrimonyShare: number;
  canRun: boolean;
  hasApplied: boolean;
  canVote: boolean;
  hasVoted: boolean;
  candidates: MunicipalCandidateSummary[];
  taxHistory: MunicipalTaxYearSummary[];
  lawProposal: MunicipalLawProposalStatus | null;
}

export interface MunicipalLawProposalStatus {
  id: string;
  startYear: number;
  endYear: number;
  description: string[];
  favorableVotes: number;
  opposingVotes: number;
  canVote: boolean;
  hasVoted: boolean;
  currentVote: 'favor' | 'oppose' | null;
}

export type MunicipalExtraordinaryResidentSummary = ExtraordinaryResidentProfile;

export interface MunicipalResidentDetails {
  groups: ResidentGroup[];
  extraordinaryResidents: MunicipalExtraordinaryResidentSummary[];
}

export interface MunicipalElectionCandidateResult {
  candidateUserId: string;
  votes: number;
  registeredOrder: string;
}

export function selectMunicipalElectionWinner<T extends MunicipalElectionCandidateResult>(
  candidates: readonly T[],
): T | null {
  let winner: T | null = null;
  for (const candidate of candidates) {
    if (
      !Number.isSafeInteger(candidate.votes) ||
      candidate.votes < 0 ||
      !/^\d+$/.test(candidate.registeredOrder)
    ) {
      throw new RangeError('Os resultados da eleição municipal são inválidos.');
    }
    if (
      !winner ||
      candidate.votes > winner.votes ||
      (candidate.votes === winner.votes &&
        comparePositiveIntegerStrings(candidate.registeredOrder, winner.registeredOrder) < 0)
    ) {
      winner = candidate;
    }
  }
  return winner;
}

function comparePositiveIntegerStrings(left: string, right: string): number {
  const normalizedLeft = left.replace(/^0+(?=\d)/, '');
  const normalizedRight = right.replace(/^0+(?=\d)/, '');
  if (normalizedLeft.length !== normalizedRight.length) {
    return normalizedLeft.length - normalizedRight.length;
  }
  return normalizedLeft < normalizedRight ? -1 : normalizedLeft > normalizedRight ? 1 : 0;
}

export function getMunicipalMandateStartYear(year: number): number {
  if (!Number.isSafeInteger(year)) {
    throw new RangeError('O ano eleitoral precisa ser um inteiro seguro.');
  }
  return (
    MUNICIPAL_ELECTION_EPOCH_YEAR +
    Math.floor((year - MUNICIPAL_ELECTION_EPOCH_YEAR) / MAYORAL_MANDATE_YEARS) *
      MAYORAL_MANDATE_YEARS
  );
}

export function getMunicipalElectionCycle(year: number): MunicipalElectionCycle {
  const mandateStartYear = getMunicipalMandateStartYear(year);
  const mandateYear = year - mandateStartYear + 1;
  return {
    mandateStartYear,
    mandateYear,
    phase: mandateYear === 1
      ? 'mandate'
      : mandateYear === 4
        ? 'voting'
        : 'candidacy',
  };
}

export function hasRequiredCityPatrimonyShare(
  cityPatrimony: number,
  totalPatrimony: number,
  minimumShare: number,
): boolean {
  if (
    !Number.isFinite(cityPatrimony) ||
    !Number.isFinite(totalPatrimony) ||
    !Number.isFinite(minimumShare) ||
    minimumShare < 0 ||
    minimumShare > 1
  ) {
    throw new RangeError('Os valores de elegibilidade patrimonial são inválidos.');
  }
  return totalPatrimony > 0 && cityPatrimony / totalPatrimony >= minimumShare;
}

export function canRunForMayor(
  cityPatrimony: number,
  totalPatrimony: number,
  isMaster: boolean,
): boolean {
  return isMaster || hasRequiredCityPatrimonyShare(
    cityPatrimony,
    totalPatrimony,
    MIN_CANDIDATE_CITY_PATRIMONY_SHARE,
  );
}

export function canVoteForMayor(cityPatrimony: number, totalPatrimony: number): boolean {
  return hasRequiredCityPatrimonyShare(
    cityPatrimony,
    totalPatrimony,
    MIN_VOTER_CITY_PATRIMONY_SHARE,
  );
}

export function canVoteForMunicipalLaw(
  cityPatrimony: number,
  cityTotalPatrimony: number,
): boolean {
  return hasRequiredCityPatrimonyShare(
    cityPatrimony,
    cityTotalPatrimony,
    MIN_VOTER_CITY_PATRIMONY_SHARE,
  );
}

export function isMunicipalLawProposalApproved(favorableVotes: number, opposingVotes: number): boolean {
  if (!Number.isSafeInteger(favorableVotes) || favorableVotes < 0 ||
      !Number.isSafeInteger(opposingVotes) || opposingVotes < 0) {
    throw new RangeError('Os votos da proposta municipal são inválidos.');
  }
  return favorableVotes >= opposingVotes;
}
