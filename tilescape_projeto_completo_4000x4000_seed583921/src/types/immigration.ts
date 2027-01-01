import { RESIDENCES, type ResidentialBuilding } from './residence.js';

export const IMMIGRANTS_PER_DAY = 40;
export const IMMIGRATION_POPULATION_LIMIT = 1000;
export const PERSONAL_IMMIGRANTS_PER_DAY = 4;
export const PERSONAL_IMMIGRATION_LIMIT = 100;

type ImmigrationCandidate = Pick<ResidentialBuilding, 'id' | 'type' | 'status' | 'rent' | 'occupants'>;

export function getCityPopulation(buildings: Pick<ResidentialBuilding, 'occupants'>[]): number {
  return buildings.reduce((total, building) => total + building.occupants, 0);
}

export function getPersonalImmigrantArrivals(immigrantsReceived: number): number {
  if (
    !Number.isSafeInteger(immigrantsReceived) ||
    immigrantsReceived < 0 ||
    immigrantsReceived > PERSONAL_IMMIGRATION_LIMIT
  ) {
    throw new RangeError('A quantidade de imigrantes recebidos é inválida.');
  }
  return Math.min(
    PERSONAL_IMMIGRANTS_PER_DAY,
    PERSONAL_IMMIGRATION_LIMIT - immigrantsReceived,
  );
}

// Imigrantes ocupam primeiro as casas mais baratas; empate vai para o maior apreço local.
export function allocateImmigrants(
  buildings: ImmigrationCandidate[],
  arrivals: number = IMMIGRANTS_PER_DAY,
): Map<string, number> {
  const additions = new Map<string, number>();
  const candidates = buildings
    .filter((building) => building.status === 'completed' && RESIDENCES[building.type].kind === 'residence')
    .sort(
      (a, b) =>
        a.rent - b.rent ||
        RESIDENCES[b.type].localAppeal - RESIDENCES[a.type].localAppeal ||
        a.id.localeCompare(b.id),
    );

  let remaining = arrivals;
  for (const building of candidates) {
    if (remaining <= 0) break;
    const free = RESIDENCES[building.type].capacity - building.occupants;
    if (free <= 0) continue;
    const moving = Math.min(free, remaining);
    additions.set(building.id, moving);
    remaining -= moving;
  }
  return additions;
}

export function allocateFestivalImmigrants(
  buildings: ImmigrationCandidate[],
  jobVacancies: number,
): Map<string, number> {
  if (!Number.isSafeInteger(jobVacancies) || jobVacancies < 0) {
    throw new RangeError('A quantidade de vagas de emprego é inválida.');
  }
  return jobVacancies > 0 ? allocateImmigrants(buildings, 1) : new Map();
}
