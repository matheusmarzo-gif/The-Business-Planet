export type ResidentStatus = 'active' | 'dependent';
export type EducationLevel = 0 | 1 | 2 | 3 | 4;

export interface ResidentGroup {
  status: ResidentStatus;
  educationLevel: EducationLevel;
  people: number;
  averageQualification: number;
}

export interface ResidentIndividual {
  id: string;
  status: ResidentStatus;
  educationLevel: EducationLevel;
  qualification: number;
}

export interface ExtraordinaryResidentSummary extends ResidentIndividual {
  name: string;
  age: number;
  workplace: string | null;
}

export interface ExtraordinaryResidentProfile extends ExtraordinaryResidentSummary {
  residence: string;
}

export interface ResidenceResidentDetails {
  groups: ResidentGroup[];
  extraordinaryResidents: ExtraordinaryResidentSummary[];
}

export interface ResidentHome {
  id: string;
  occupants: number;
  capacity: number;
  associatedBenefit: number;
}

export interface ResidentGroupAllocation extends ResidentGroup {
  residenceId: string;
}

export interface ResidentIndividualAllocation extends ResidentIndividual {
  residenceId: string;
}

export interface NewExtraordinaryGroup {
  residenceId: string;
  status: ResidentStatus;
  educationLevel: EducationLevel;
  people: number;
  averageQualification: number;
}

export interface ResidentAllocation {
  groups: ResidentGroupAllocation[];
  individuals: ResidentIndividualAllocation[];
  newExtraordinaryGroups: NewExtraordinaryGroup[];
}

function assertCount(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${label} precisa ser um inteiro não negativo.`);
  }
}

function assertQualification(value: number): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError('A qualificação média precisa ser finita e não negativa.');
  }
}

function assertGroup(group: ResidentGroup): void {
  assertCount(group.people, 'A quantidade de moradores');
  if (!Number.isInteger(group.educationLevel) || group.educationLevel < 0 || group.educationLevel > 4) {
    throw new RangeError('O nível de escolaridade precisa estar entre 0 e 4.');
  }
  assertQualification(group.averageQualification);
}

function mergeGroup(
  groups: Map<string, ResidentGroupAllocation>,
  residenceId: string,
  group: ResidentGroup,
): void {
  const key = `${residenceId}:${group.status}:${group.educationLevel}`;
  const previous = groups.get(key);
  if (!previous) {
    groups.set(key, { ...group, residenceId });
    return;
  }
  const people = previous.people + group.people;
  groups.set(key, {
    ...previous,
    people,
    averageQualification:
      (previous.averageQualification * previous.people +
        group.averageQualification * group.people) /
      people,
  });
}

function getBaseSegmentSizes(people: number): number[] {
  const sizes: number[] = [];
  let remaining = people;
  while (remaining > 0) {
    let segmentSize = 1;
    for (let candidate = 9; candidate < remaining; candidate *= 10) {
      segmentSize = candidate;
      if (candidate > Number.MAX_SAFE_INTEGER / 10) break;
    }
    const repetitions = Math.floor(remaining / segmentSize);
    for (let index = 0; index < repetitions; index += 1) sizes.push(segmentSize);
    remaining -= repetitions * segmentSize;
  }
  return sizes;
}

function getConditionalMean(
  lowerBound: number,
  upperBound: number,
  mean: number,
): number {
  if (mean === 0) return 0;
  const width = upperBound - lowerBound;
  const exponent = width / mean;
  const tail = exponent > 700 ? 0 : width / Math.expm1(exponent);
  return lowerBound + mean - tail;
}

export function segmentResidentGroup(
  people: number,
  averageQualification: number,
): ResidentGroup[] {
  assertCount(people, 'A quantidade de moradores');
  assertQualification(averageQualification);
  if (people === 0) return [];
  if (people === 1) {
    return [{
      status: 'active',
      educationLevel: 0,
      people: 1,
      averageQualification,
    }];
  }

  const sizes = getBaseSegmentSizes(people);
  const segments: ResidentGroup[] = [];
  let cumulativePeople = 0;
  let cumulativeMean = 0;
  for (let index = 0; index < sizes.length; index += 1) {
    const size = sizes[index];
    if (index === sizes.length - 1) {
      segments.push({
        status: 'active',
        educationLevel: 0,
        people: size,
        averageQualification:
          (people * averageQualification - cumulativeMean) / size,
      });
      continue;
    }
    const previousFraction = cumulativePeople / people;
    cumulativePeople += size;
    const fraction = cumulativePeople / people;
    const lowerBound =
      previousFraction === 0
        ? 0
        : -Math.log1p(-previousFraction) * averageQualification;
    const upperBound = -Math.log1p(-fraction) * averageQualification;
    const segmentMean = getConditionalMean(lowerBound, upperBound, averageQualification);
    segments.push({
      status: 'active',
      educationLevel: 0,
      people: size,
      averageQualification: segmentMean,
    });
    cumulativeMean += size * segmentMean;
  }
  return segments;
}

export function createInitialResidentGroups(
  residences: readonly Pick<ResidentHome, 'id' | 'occupants' | 'associatedBenefit'>[],
  activeShare = 0.9,
): ResidentGroupAllocation[] {
  if (!Number.isFinite(activeShare) || activeShare < 0 || activeShare > 1) {
    throw new RangeError('A proporção de moradores ativos precisa estar entre 0 e 1.');
  }
  const ordered = [...residences].sort(
    (first, second) =>
      second.associatedBenefit - first.associatedBenefit ||
      first.id.localeCompare(second.id),
  );
  const totalPeople = ordered.reduce((total, home) => {
    assertCount(home.occupants, 'A quantidade de moradores');
    return total + home.occupants;
  }, 0);
  const totalActive = Math.round(totalPeople * activeShare);
  let cumulativePeople = 0;
  let cumulativeActive = 0;
  let previousActive = 0;
  const groups: ResidentGroupAllocation[] = [];
  for (const home of ordered) {
    cumulativePeople += home.occupants;
    cumulativeActive = Math.floor((cumulativePeople * totalActive) / Math.max(1, totalPeople));
    const active = cumulativeActive - previousActive;
    previousActive = cumulativeActive;
    const dependent = home.occupants - active;
    if (active > 0) {
      groups.push({
        residenceId: home.id,
        status: 'active',
        educationLevel: 0,
        people: active,
        averageQualification: 5,
      });
    }
    if (dependent > 0) {
      groups.push({
        residenceId: home.id,
        status: 'dependent',
        educationLevel: 0,
        people: dependent,
        averageQualification: 5,
      });
    }
  }
  return groups;
}

function validateHome(home: ResidentHome): void {
  assertCount(home.occupants, 'A ocupação da residência');
  assertCount(home.capacity, 'A capacidade da residência');
  if (home.occupants > home.capacity) {
    throw new RangeError('A ocupação da residência não pode exceder sua capacidade.');
  }
  if (!Number.isFinite(home.associatedBenefit) || home.associatedBenefit < 0) {
    throw new RangeError('O benefício associado precisa ser finito e não negativo.');
  }
}

function splitGroupForAvailableCapacity(
  group: ResidentGroup,
  maxCapacity: number,
): ResidentGroup[] {
  if (group.people <= maxCapacity) return [group];
  if (maxCapacity < 1) {
    throw new RangeError('Não há vagas suficientes para alocar todos os moradores.');
  }
  const firstSegments = segmentResidentGroup(group.people, group.averageQualification);
  const result: ResidentGroup[] = [];
  const pending = [...firstSegments].reverse();
  while (pending.length > 0) {
    const segment = pending.pop();
    if (!segment) continue;
    const normalized = {
      ...segment,
      status: group.status,
      educationLevel: group.educationLevel,
    } satisfies ResidentGroup;
    if (normalized.people <= maxCapacity) {
      result.push(normalized);
    } else {
      const children = segmentResidentGroup(
        normalized.people,
        normalized.averageQualification,
      ).map((child) => ({
        ...child,
        status: group.status,
        educationLevel: group.educationLevel,
      }));
      pending.push(...children.reverse());
    }
  }
  return result;
}

export function allocateResidentGroups(
  residences: readonly ResidentHome[],
  inputGroups: readonly ResidentGroup[],
  existingIndividuals: readonly ResidentIndividual[],
): ResidentAllocation {
  const orderedHomes = [...residences].sort(
    (first, second) =>
      second.associatedBenefit - first.associatedBenefit ||
      first.id.localeCompare(second.id),
  );
  for (const home of orderedHomes) validateHome(home);
  const homePopulation = orderedHomes.reduce((total, home) => total + home.occupants, 0);
  const mergedInputGroups = new Map<string, ResidentGroup>();
  for (const group of inputGroups) {
    assertGroup(group);
    if (group.people === 0) continue;
    const key = `${group.status}:${group.educationLevel}`;
    const previous = mergedInputGroups.get(key);
    if (!previous) {
      mergedInputGroups.set(key, { ...group });
      continue;
    }
    const people = previous.people + group.people;
    mergedInputGroups.set(key, {
      ...previous,
      people,
      averageQualification:
        (previous.averageQualification * previous.people +
          group.averageQualification * group.people) /
        people,
    });
  }
  const allGroups = [...mergedInputGroups.values()];
  for (const individual of existingIndividuals) {
    assertQualification(individual.qualification);
    if (
      !Number.isInteger(individual.educationLevel) ||
      individual.educationLevel < 0 ||
      individual.educationLevel > 4
    ) {
      throw new RangeError('O nível de escolaridade da pessoa precisa estar entre 0 e 4.');
    }
  }
  const representedPopulation =
    allGroups.reduce((total, group) => total + group.people, 0) +
    existingIndividuals.length;
  if (representedPopulation !== homePopulation) {
    throw new RangeError(
      'A soma dos grupos e das pessoas extraordinárias deve corresponder aos moradores das residências.',
    );
  }

  const populationByStatus = new Map<ResidentStatus, number>([
    ['active', 0],
    ['dependent', 0],
  ]);
  for (const group of allGroups) {
    populationByStatus.set(
      group.status,
      (populationByStatus.get(group.status) ?? 0) + group.people,
    );
  }
  for (const individual of existingIndividuals) {
    populationByStatus.set(
      individual.status,
      (populationByStatus.get(individual.status) ?? 0) + 1,
    );
  }

  const activePopulation = populationByStatus.get('active') ?? 0;
  let cumulativePeople = 0;
  let cumulativeActive = 0;
  let previousCumulativeActive = 0;
  const remainingSlots = new Map<string, Map<ResidentStatus, number>>();
  for (const home of orderedHomes) {
    cumulativePeople += home.occupants;
    cumulativeActive = Math.floor(
      (cumulativePeople * activePopulation) / Math.max(1, homePopulation),
    );
    const activeSlots = cumulativeActive - previousCumulativeActive;
    previousCumulativeActive = cumulativeActive;
    remainingSlots.set(home.id, new Map([
      ['active', activeSlots],
      ['dependent', home.occupants - activeSlots],
    ]));
  }

  const allocatedGroups = new Map<string, ResidentGroupAllocation>();
  const allocatedIndividuals: ResidentIndividualAllocation[] = [];
  const newExtraordinaryGroups: NewExtraordinaryGroup[] = [];
  const statuses: readonly ResidentStatus[] = ['active', 'dependent'];
  for (const status of statuses) {
    for (let educationLevel = 4; educationLevel >= 0; educationLevel -= 1) {
      const group = allGroups.find(
        (candidate) =>
          candidate.status === status &&
          candidate.educationLevel === educationLevel,
      );
      const individuals = existingIndividuals
        .filter(
          (individual) =>
            individual.status === status &&
            individual.educationLevel === educationLevel,
        )
        .sort(
          (first, second) =>
            second.qualification - first.qualification ||
            first.id.localeCompare(second.id),
        );
      const maxCapacity = Math.max(
        0,
        ...orderedHomes.map((home) => remainingSlots.get(home.id)?.get(status) ?? 0),
      );
      if (group && maxCapacity === 0) {
        throw new RangeError('Não há vagas suficientes para alocar todos os moradores.');
      }
      const pendingGroups = group
        ? splitGroupForAvailableCapacity(group, maxCapacity).map((segment, index) => ({
            kind: 'group' as const,
            group: segment,
            stableOrder: index,
          }))
        : [];
      const pending = [
        ...pendingGroups,
        ...individuals.map((individual, index) => ({
          kind: 'individual' as const,
          individual,
          stableOrder: index,
        })),
      ];

      while (pending.length > 0) {
        pending.sort((first, second) => {
          const firstQualification = first.kind === 'group'
            ? first.group.averageQualification
            : first.individual.qualification;
          const secondQualification = second.kind === 'group'
            ? second.group.averageQualification
            : second.individual.qualification;
          return (
            secondQualification - firstQualification ||
            first.stableOrder - second.stableOrder
          );
        });
        const next = pending.shift();
        if (!next) continue;
        const people = next.kind === 'group' ? next.group.people : 1;
        const destination = orderedHomes.find(
          (home) => (remainingSlots.get(home.id)?.get(status) ?? 0) >= people,
        );
        if (destination) {
          const slots = remainingSlots.get(destination.id);
          if (!slots) throw new Error('A residência perdeu suas vagas durante a alocação.');
          slots.set(status, (slots.get(status) ?? 0) - people);
          if (next.kind === 'individual') {
            allocatedIndividuals.push({
              ...next.individual,
              residenceId: destination.id,
            });
          } else if (next.group.averageQualification >= 100) {
            newExtraordinaryGroups.push({
              residenceId: destination.id,
              status,
              educationLevel: educationLevel as EducationLevel,
              people,
              averageQualification: next.group.averageQualification,
            });
          } else {
            mergeGroup(allocatedGroups, destination.id, next.group);
          }
          continue;
        }

        if (next.kind === 'individual') {
          throw new RangeError('Não há vaga residencial para uma pessoa extraordinária.');
        }
        const largestFreeCapacity = Math.max(
          0,
          ...orderedHomes.map((home) => remainingSlots.get(home.id)?.get(status) ?? 0),
        );
        if (largestFreeCapacity < 1 || next.group.people < 2) {
          throw new RangeError('Não há vagas suficientes para alocar todos os moradores.');
        }
        const children = splitGroupForAvailableCapacity(
          next.group,
          largestFreeCapacity,
        ).map((child, index) => ({
          kind: 'group' as const,
          group: child,
          stableOrder: index,
        }));
        pending.push(...children);
      }
    }
  }

  return {
    groups: [...allocatedGroups.values()],
    individuals: allocatedIndividuals,
    newExtraordinaryGroups,
  };
}

export function roundPopulationCount(
  population: number,
  rate: number,
  random: () => number = Math.random,
): number {
  assertCount(population, 'A população');
  if (!Number.isFinite(rate) || rate < 0 || rate > 1) {
    throw new RangeError('A taxa precisa estar entre 0 e 1.');
  }
  const expected = population * rate;
  const whole = Math.floor(expected);
  const fraction = expected - whole;
  if (fraction === 0) return whole;
  const chance = random();
  if (!Number.isFinite(chance) || chance < 0 || chance >= 1) {
    throw new RangeError('O gerador aleatório deve retornar um valor entre 0 e 1.');
  }
  return whole + (chance < fraction ? 1 : 0);
}

export function transitionResidentGroups(
  groups: readonly ResidentGroup[],
  random: () => number = Math.random,
  studyingDependentsByEducationLevel: ReadonlyMap<number, number> = new Map(),
  studyingPromotionRate = 0.09,
): ResidentGroup[] {
  if (!Number.isFinite(studyingPromotionRate) || studyingPromotionRate < 0 || studyingPromotionRate > 0.09) {
    throw new RangeError('A taxa de promoção de estudantes é inválida.');
  }
  const merged = new Map<string, ResidentGroup>();
  const add = (group: ResidentGroup) => {
    if (group.people <= 0) return;
    const key = `${group.status}:${group.educationLevel}`;
    const previous = merged.get(key);
    if (!previous) {
      merged.set(key, { ...group });
      return;
    }
    const people = previous.people + group.people;
    merged.set(key, {
      ...previous,
      people,
      averageQualification:
        (previous.averageQualification * previous.people +
          group.averageQualification * group.people) /
        people,
    });
  };

  const promotionCounts = new Map<ResidentGroup, number>();
  for (const group of groups) {
    assertGroup(group);
    if (group.status === 'dependent') {
      const studying = Math.min(
        group.people,
        studyingDependentsByEducationLevel.get(group.educationLevel) ?? 0,
      );
      const notStudying = group.people - studying;
      const promoted = studying > 0
        ? roundPopulationCount(studying, studyingPromotionRate, random) +
          roundPopulationCount(notStudying, 0.09, random)
        : roundPopulationCount(group.people, 0.09, random);
      promotionCounts.set(group, promoted);
    }
  }
  for (const group of groups) {
    if (group.status !== 'dependent') continue;
    const promoted = promotionCounts.get(group) ?? 0;
    add({ ...group, people: group.people - promoted });
    add({
      ...group,
      status: 'active',
      people: promoted,
    });
  }
  for (const group of groups) {
    if (group.status !== 'active') continue;
    const demoted = roundPopulationCount(group.people, 0.015, random);
    add({ ...group, people: group.people - demoted });
    add({
      status: 'dependent',
      educationLevel: 0,
      people: demoted,
      averageQualification: 5,
    });
  }
  return [...merged.values()].sort(
    (first, second) =>
      first.status.localeCompare(second.status) ||
      second.educationLevel - first.educationLevel,
  );
}

export function getExtraordinaryDeathRate(age: number): number {
  if (!Number.isSafeInteger(age) || age < 0) {
    throw new RangeError('A idade precisa ser um inteiro não negativo.');
  }
  if (age > 90) return 0.25;
  if (age > 80) return 0.1;
  if (age > 70) return 0.05;
  if (age > 60) return 0.02;
  return 0;
}
