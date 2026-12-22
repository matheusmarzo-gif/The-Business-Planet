import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import {
  allocateResidentGroups,
  createInitialResidentGroups,
  getExtraordinaryDeathRate,
  transitionResidentGroups,
  type EducationLevel,
  type ResidentGroup,
  type ResidentHome,
  type ResidentIndividual,
  type ResidentStatus,
} from '../src/types/resident-qualification.js';
import { RESIDENCES, type ResidenceType } from '../src/types/residence.js';

const RESIDENCE_TYPES = Object.entries(RESIDENCES)
  .filter(([, definition]) => definition.kind === 'residence')
  .map(([type]) => type);

const GIVEN_NAMES = [
  'Aldric', 'Alina', 'Amara', 'Baldwin', 'Beatriz', 'Cedric', 'Daria', 'Edric',
  'Elena', 'Frederic', 'Helena', 'Isolde', 'Leofric', 'Matilda', 'Rowan', 'Sabina',
];
const FAMILY_NAMES = [
  'Ashford', 'Blackwood', 'Briar', 'Cavendish', 'Dunmore', 'Fairchild', 'Grey',
  'Hawthorne', 'Kingsley', 'Lockwood', 'Marlowe', 'Rivers', 'Thornfield', 'Wycliffe',
];

type ResidentGroupRow = {
  residence_id: string;
  city_id: string;
  status: ResidentStatus;
  education_level: number;
  people: number;
  average_qualification: number;
};

type ExtraordinaryResidentRow = {
  id: string;
  city_id: string;
  residence_id: string;
  age: number;
  name: string;
  status: ResidentStatus;
  education_level: number;
  qualification: number;
  is_founder: boolean;
};

type ResidentHomeRow = {
  id: string;
  city_id: string;
  building_type: ResidenceType;
  occupants: number;
};

export type ResidentEvacuationResult =
  | { status: 'empty'; cityId: string }
  | { status: 'moved'; cityId: string }
  | { status: 'insufficient_capacity'; cityId: string };

function randomItem<T>(items: readonly T[]): T {
  const index = Math.floor(Math.random() * items.length);
  const item = items[index];
  if (item === undefined) throw new Error('Não há nomes disponíveis para criar um morador.');
  return item;
}

function createResidentName(): string {
  return `${randomItem(GIVEN_NAMES)} ${randomItem(FAMILY_NAMES)}`;
}

function getExtraordinaryBonusLimit(people: number): number {
  if (people === 1) return 0;
  if (people <= 4) return 0.05;
  if (people <= 10) return 0.15;
  if (people <= 30) return 0.2;
  return 0.25;
}

async function insertResidentGroup(
  client: PoolClient,
  residenceId: string,
  status: ResidentStatus,
  educationLevel: EducationLevel,
  people: number,
  averageQualification: number,
): Promise<void> {
  if (people <= 0) return;
  await client.query(
    `INSERT INTO resident_population_groups
       (residence_id, status, education_level, people, average_qualification)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (residence_id, status, education_level)
     DO UPDATE SET
       people = resident_population_groups.people + EXCLUDED.people,
       average_qualification =
         (resident_population_groups.people * resident_population_groups.average_qualification
           + EXCLUDED.people * EXCLUDED.average_qualification)
         / (resident_population_groups.people + EXCLUDED.people)`,
    [residenceId, status, educationLevel, people, averageQualification],
  );
}

async function persistGroups(
  client: PoolClient,
  residenceId: string,
  groups: readonly ResidentGroup[],
): Promise<void> {
  await persistAllocatedGroups(
    client,
    groups.map((group) => ({ ...group, residenceId })),
  );
}

async function persistAllocatedGroups(
  client: PoolClient,
  groups: readonly (ResidentGroup & { residenceId: string })[],
): Promise<void> {
  const nonEmptyGroups = groups.filter((group) => group.people > 0);
  if (nonEmptyGroups.length === 0) return;
  await client.query(
    `INSERT INTO resident_population_groups
       (residence_id, status, education_level, people, average_qualification)
     SELECT batch.residence_id, batch.status, batch.education_level,
            batch.people, batch.average_qualification
     FROM UNNEST(
       $1::uuid[], $2::text[], $3::smallint[], $4::integer[], $5::double precision[]
     ) AS batch(residence_id, status, education_level, people, average_qualification)`,
    [
      nonEmptyGroups.map(({ residenceId }) => residenceId),
      nonEmptyGroups.map(({ status }) => status),
      nonEmptyGroups.map(({ educationLevel }) => educationLevel),
      nonEmptyGroups.map(({ people }) => people),
      nonEmptyGroups.map(({ averageQualification }) => averageQualification),
    ],
  );
}

async function insertExtraordinaryResidents(
  client: PoolClient,
  cityId: string,
  residenceId: string,
  status: ResidentStatus,
  educationLevel: EducationLevel,
  people: number,
  averageQualification: number,
  isFounder = false,
): Promise<void> {
  if (people <= 0) return;
  const bonusLimit = isFounder ? 0 : getExtraordinaryBonusLimit(people);
  const rows = Array.from({ length: people }, () => ({
    id: randomUUID(),
    name: createResidentName(),
    age: isFounder ? 28 : 18 + Math.floor(Math.random() * 43),
    qualification: isFounder
      ? averageQualification
      : averageQualification * (1 + Math.random() * bonusLimit),
  }));
  await client.query(
    `INSERT INTO extraordinary_residents
       (id, city_id, residence_id, name, age, status, education_level,
        qualification, is_founder)
     SELECT batch.id, $1, $2, batch.name, batch.age, $3, $4,
            batch.qualification, $5
     FROM UNNEST(
       $6::uuid[], $7::text[], $8::smallint[], $9::double precision[]
     ) AS batch(id, name, age, qualification)`,
    [
      cityId,
      residenceId,
      status,
      educationLevel,
      isFounder,
      rows.map(({ id }) => id),
      rows.map(({ name }) => name),
      rows.map(({ age }) => age),
      rows.map(({ qualification }) => qualification),
    ],
  );
}

function mergeResidentGroups(groups: readonly ResidentGroup[]): ResidentGroup[] {
  const merged = new Map<string, ResidentGroup>();
  for (const group of groups) {
    const key = `${group.status}:${group.educationLevel}`;
    const previous = merged.get(key);
    if (!previous) {
      merged.set(key, { ...group });
      continue;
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
  }
  return [...merged.values()];
}

export async function addNewResidentsToResidence(
  client: PoolClient,
  residenceId: string,
  people: number,
  status: ResidentStatus,
): Promise<void> {
  if (!Number.isSafeInteger(people) || people < 0) {
    throw new RangeError('A quantidade de novos moradores precisa ser não negativa.');
  }
  await insertResidentGroup(client, residenceId, status, 0, people, 5);
}

export async function removeOrdinaryResidentsFromCity(
  client: PoolClient,
  cityId: string,
  people: number,
): Promise<void> {
  if (!Number.isSafeInteger(people) || people < 0) {
    throw new RangeError('A quantidade de moradores removidos precisa ser não negativa.');
  }
  let remaining = people;
  const { rows } = await client.query<{
    residence_id: string;
    status: ResidentStatus;
    education_level: EducationLevel;
    people: number;
  }>(
    `SELECT population.residence_id, population.status, population.education_level,
            population.people
     FROM resident_population_groups AS population
     JOIN all_buildings AS home ON home.id = population.residence_id
     WHERE home.city_id = $1
     ORDER BY CASE population.status WHEN 'dependent' THEN 0 ELSE 1 END,
              population.education_level ASC, population.residence_id ASC
     FOR UPDATE OF population`,
    [cityId],
  );
  for (const group of rows) {
    if (remaining === 0) break;
    const removed = Math.min(remaining, group.people);
    if (removed === group.people) {
      await client.query(
        `DELETE FROM resident_population_groups
         WHERE residence_id = $1 AND status = $2 AND education_level = $3`,
        [group.residence_id, group.status, group.education_level],
      );
    } else {
      await client.query(
        `UPDATE resident_population_groups
         SET people = people - $4
         WHERE residence_id = $1 AND status = $2 AND education_level = $3`,
        [group.residence_id, group.status, group.education_level, removed],
      );
    }
    remaining -= removed;
  }
  if (remaining > 0) {
    throw new Error(
      `A cidade ${cityId} não tem grupos agregados suficientes para remover ${people} moradores.`,
    );
  }
}

export async function evacuateResidentsFromResidence(
  client: PoolClient,
  residenceId: string,
  excludedOwnerId?: string,
): Promise<ResidentEvacuationResult> {
  const { rows: residenceRows } = await client.query<ResidentHomeRow>(
    `SELECT id, city_id, building_type, occupants
     FROM all_buildings
     WHERE id = $1 AND status = 'completed'
       AND building_type = ANY($2::text[])
     FOR UPDATE`,
    [residenceId, RESIDENCE_TYPES],
  );
  const residence = residenceRows[0];
  if (!residence) {
    throw new Error(`A residência concluída ${residenceId} não foi encontrada.`);
  }
  const { rows: populationRows } = await client.query<{
    recorded_population: number;
  }>(
    `SELECT
       (SELECT COALESCE(SUM(people), 0)::int
        FROM resident_population_groups WHERE residence_id = $1)
       + (SELECT COUNT(*)::int
          FROM extraordinary_residents WHERE residence_id = $1)
         AS recorded_population`,
    [residenceId],
  );
  const recordedPopulation = populationRows[0]?.recorded_population ?? 0;
  if (recordedPopulation !== residence.occupants) {
    throw new Error(
      `A população registrada (${recordedPopulation}) não corresponde aos ocupantes (${residence.occupants}) da residência ${residenceId}.`,
    );
  }
  if (residence.occupants === 0) {
    return { status: 'empty', cityId: residence.city_id };
  }

  const { rows: destinationRows } = await client.query<ResidentHomeRow & {
    created_by: string;
  }>(
    `SELECT id, city_id, building_type, occupants, created_by
     FROM all_buildings
     WHERE city_id = $1 AND id <> $2 AND status = 'completed'
       AND building_type = ANY($3::text[])
       AND ($4::text IS NULL OR created_by <> $4)
     ORDER BY id
     FOR UPDATE`,
    [residence.city_id, residenceId, RESIDENCE_TYPES, excludedOwnerId ?? null],
  );
  let remaining = residence.occupants;
  const transfers: { id: string; occupants: number }[] = [];
  for (const destination of destinationRows) {
    const capacity = RESIDENCES[destination.building_type].capacity;
    const available = Math.max(0, capacity - destination.occupants);
    const transferred = Math.min(remaining, available);
    if (transferred > 0) {
      transfers.push({
        id: destination.id,
        occupants: destination.occupants + transferred,
      });
      remaining -= transferred;
    }
    if (remaining === 0) break;
  }
  if (remaining > 0) {
    return { status: 'insufficient_capacity', cityId: residence.city_id };
  }

  const firstDestinationId = transfers[0]?.id;
  if (!firstDestinationId) {
    throw new Error(`Não foi selecionada uma residência para evacuar ${residenceId}.`);
  }
  await client.query(
    `INSERT INTO resident_population_groups
       (residence_id, status, education_level, people, average_qualification)
     SELECT $2, status, education_level, people, average_qualification
     FROM resident_population_groups
     WHERE residence_id = $1
     ON CONFLICT (residence_id, status, education_level)
     DO UPDATE SET
       people = resident_population_groups.people + EXCLUDED.people,
       average_qualification =
         (resident_population_groups.people * resident_population_groups.average_qualification
           + EXCLUDED.people * EXCLUDED.average_qualification)
         / (resident_population_groups.people + EXCLUDED.people)`,
    [residenceId, firstDestinationId],
  );
  await client.query(
    'DELETE FROM resident_population_groups WHERE residence_id = $1',
    [residenceId],
  );
  await client.query(
    `UPDATE extraordinary_residents
     SET residence_id = $2, workplace_id = NULL
     WHERE residence_id = $1`,
    [residenceId, firstDestinationId],
  );
  await client.query(
    `UPDATE all_buildings AS home
     SET occupants = changes.occupants
     FROM UNNEST($1::uuid[], $2::integer[]) AS changes(id, occupants)
     WHERE home.id = changes.id`,
    [transfers.map(({ id }) => id), transfers.map(({ occupants }) => occupants)],
  );
  await client.query(
    'UPDATE all_buildings SET occupants = 0 WHERE id = $1',
    [residenceId],
  );
  await reallocateResidentQualifications(client, [residence.city_id]);
  return { status: 'moved', cityId: residence.city_id };
}

export async function getActiveResidentCounts(
  client: PoolClient,
  cityId?: string,
): Promise<Map<string, number>> {
  const { rows } = await client.query<{ residence_id: string; people: number }>(
    `SELECT residents.residence_id, SUM(residents.people)::int AS people
     FROM (
       SELECT residence_id, people
       FROM resident_population_groups
       WHERE status = 'active'
       UNION ALL
       SELECT residence_id, COUNT(*)::int AS people
       FROM extraordinary_residents
       WHERE status = 'active'
       GROUP BY residence_id
     ) AS residents
     JOIN all_buildings AS home ON home.id = residents.residence_id
     WHERE ($1::uuid IS NULL OR home.city_id = $1)
     GROUP BY residents.residence_id`,
    [cityId ?? null],
  );
  return new Map(rows.map((row) => [row.residence_id, row.people]));
}

export async function reallocateResidentQualifications(
  client: PoolClient,
  cityIds: readonly string[],
  associatedBenefits: ReadonlyMap<string, number> = new Map(),
): Promise<boolean> {
  const uniqueCityIds = [...new Set(cityIds)];
  if (uniqueCityIds.length === 0) return false;
  const { rows: homes } = await client.query<ResidentHomeRow>(
    `SELECT id, city_id, building_type, occupants
     FROM all_buildings
     WHERE city_id = ANY($1::uuid[])
       AND status = 'completed'
       AND building_type = ANY($2::text[])
     ORDER BY city_id, id
     FOR UPDATE`,
    [uniqueCityIds, RESIDENCE_TYPES],
  );
  if (homes.length === 0) return false;
  const homeIds = homes.map((home) => home.id);
  const { rows: groupRows } = await client.query<ResidentGroupRow>(
    `SELECT population.residence_id, home.city_id, population.status,
            population.education_level, population.people,
            population.average_qualification::float8 AS average_qualification
     FROM resident_population_groups AS population
     JOIN all_buildings AS home ON home.id = population.residence_id
     WHERE home.city_id = ANY($1::uuid[])`,
    [uniqueCityIds],
  );
  const { rows: individualRows } = await client.query<ExtraordinaryResidentRow>(
    `SELECT id, city_id, residence_id, name, age, status, education_level,
            qualification::float8 AS qualification, is_founder
     FROM extraordinary_residents
     WHERE city_id = ANY($1::uuid[])
     ORDER BY city_id, id
     FOR UPDATE`,
    [uniqueCityIds],
  );
  let changed = false;

  for (const cityId of uniqueCityIds) {
    const cityHomes = homes
      .filter((home) => home.city_id === cityId)
      .map((home): ResidentHome => ({
        id: home.id,
        occupants: home.occupants,
        capacity: RESIDENCES[home.building_type].capacity,
        associatedBenefit: associatedBenefits.get(home.id) ?? 0,
      }));
    if (cityHomes.length === 0) continue;
    const groups = groupRows
      .filter((group) => group.city_id === cityId)
      .map((group): ResidentGroup => ({
        status: group.status,
        educationLevel: group.education_level as EducationLevel,
        people: group.people,
        averageQualification: group.average_qualification,
      }));
    const individuals = individualRows
      .filter((person) => person.city_id === cityId)
      .map((person): ResidentIndividual => ({
        id: person.id,
        status: person.status,
        educationLevel: person.education_level as EducationLevel,
        qualification: person.qualification,
      }));
    const allocation = allocateResidentGroups(cityHomes, groups, individuals);
    const cityHomeIds = cityHomes.map((home) => home.id);
    await client.query(
      `DELETE FROM resident_population_groups
       WHERE residence_id = ANY($1::uuid[])`,
      [cityHomeIds],
    );
    const groupsByResidence = new Map<string, ResidentGroup[]>();
    for (const group of allocation.groups) {
      const residenceGroups = groupsByResidence.get(group.residenceId) ?? [];
      residenceGroups.push(group);
      groupsByResidence.set(group.residenceId, residenceGroups);
    }
    for (const [residenceId, residenceGroups] of groupsByResidence) {
      await persistGroups(client, residenceId, residenceGroups);
    }
    if (allocation.individuals.length > 0) {
      await client.query(
        `UPDATE extraordinary_residents AS person
         SET residence_id = changes.residence_id
         FROM UNNEST($1::uuid[], $2::uuid[]) AS changes(id, residence_id)
         WHERE person.id = changes.id`,
        [
          allocation.individuals.map(({ id }) => id),
          allocation.individuals.map(({ residenceId }) => residenceId),
        ],
      );
    }
    for (const group of allocation.newExtraordinaryGroups) {
      const residence = homes.find((home) => home.id === group.residenceId);
      if (!residence) {
        throw new Error(`A residência ${group.residenceId} não pertence à cidade ${cityId}.`);
      }
      await insertExtraordinaryResidents(
        client,
        cityId,
        group.residenceId,
        group.status,
        group.educationLevel,
        group.people,
        group.averageQualification,
      );
    }
    changed = true;
  }
  return changed;
}

export async function ensureInitialExtraordinaryResidents(
  client: PoolClient,
): Promise<string[]> {
  const { rows: cityRows } = await client.query<{ id: string }>(
    `SELECT id FROM city_assemblies
     WHERE initial_extraordinary_created = false
     ORDER BY id
     FOR UPDATE`,
  );
  const createdInCities: string[] = [];
  for (const city of cityRows) {
    const { rows: homeRows } = await client.query<ResidentHomeRow>(
      `SELECT id, city_id, building_type, occupants
       FROM all_buildings
       WHERE city_id = $1
         AND status = 'completed'
         AND building_type = ANY($2::text[])
       ORDER BY id
       FOR UPDATE`,
      [city.id, RESIDENCE_TYPES],
    );
    const home = homeRows.find(
      (candidate) =>
        candidate.occupants < RESIDENCES[candidate.building_type].capacity,
    );
    if (!home) continue;
    await client.query(
      'UPDATE all_buildings SET occupants = occupants + 1 WHERE id = $1',
      [home.id],
    );
    await insertExtraordinaryResidents(
      client,
      city.id,
      home.id,
      'active',
      4,
      1,
      100 + Math.floor(Math.random() * 51),
      true,
    );
    await client.query(
      'UPDATE city_assemblies SET initial_extraordinary_created = true WHERE id = $1',
      [city.id],
    );
    createdInCities.push(city.id);
  }
  return createdInCities;
}

export async function initializeResidentPopulation(client: PoolClient): Promise<boolean> {
  const { rows: homes } = await client.query<ResidentHomeRow>(
    `SELECT id, city_id, building_type, occupants
     FROM all_buildings
     WHERE status = 'completed'
       AND building_type = ANY($1::text[])
     ORDER BY city_id, id
     FOR UPDATE`,
    [RESIDENCE_TYPES],
  );
  const { rows: groupRows } = await client.query<ResidentGroupRow>(
    `SELECT population.residence_id, home.city_id, population.status,
            population.education_level, population.people,
            population.average_qualification::float8 AS average_qualification
     FROM resident_population_groups AS population
     JOIN all_buildings AS home ON home.id = population.residence_id`,
  );
  const { rows: individualRows } = await client.query<{
    city_id: string;
    residence_id: string;
  }>('SELECT city_id, residence_id FROM extraordinary_residents');
  const initializedCities: string[] = [];
  const cityIds = [...new Set(homes.map((home) => home.city_id))];
  for (const cityId of cityIds) {
    const cityHomes = homes.filter((home) => home.city_id === cityId);
    const cityGroups = groupRows.filter((group) => group.city_id === cityId);
    const cityIndividuals = individualRows.filter((person) => person.city_id === cityId);
    const groupTotal = cityGroups.reduce((total, group) => total + group.people, 0);
    const individualTotal = cityIndividuals.length;
    if (groupTotal === 0 && individualTotal === 0) {
      await persistAllocatedGroups(
        client,
        createInitialResidentGroups(
          cityHomes.map((home) => ({
            id: home.id,
            occupants: home.occupants,
            associatedBenefit: 0,
          })),
        ),
      );
      initializedCities.push(cityId);
      continue;
    }

    const residentsByHome = new Map<string, number>();
    for (const group of cityGroups) {
      residentsByHome.set(
        group.residence_id,
        (residentsByHome.get(group.residence_id) ?? 0) + group.people,
      );
    }
    for (const person of cityIndividuals) {
      residentsByHome.set(
        person.residence_id,
        (residentsByHome.get(person.residence_id) ?? 0) + 1,
      );
    }
    for (const home of cityHomes) {
      const untracked = home.occupants - (residentsByHome.get(home.id) ?? 0);
      if (untracked > 0) {
        await insertResidentGroup(client, home.id, 'dependent', 0, untracked, 5);
        initializedCities.push(cityId);
      } else if (untracked < 0) {
        throw new Error(
          `A residência ${home.id} contém mais moradores qualificados que ocupantes registrados.`,
        );
      }
    }
  }

  const createdInCities = await ensureInitialExtraordinaryResidents(client);
  const citiesToAllocate = [...new Set([...initializedCities, ...createdInCities])];
  const allocated = await reallocateResidentQualifications(
    client,
    citiesToAllocate,
    new Map(),
  );
  return initializedCities.length > 0 || createdInCities.length > 0 || allocated;
}

export async function transitionResidentPopulationForYear(
  client: PoolClient,
  studyingPromotionRateByCity: ReadonlyMap<string, number> = new Map(),
): Promise<boolean> {
  const { rows: groupRows } = await client.query<ResidentGroupRow>(
    `SELECT population.residence_id, home.city_id, population.status,
            population.education_level, population.people,
            population.average_qualification::float8 AS average_qualification
     FROM resident_population_groups AS population
     JOIN all_buildings AS home ON home.id = population.residence_id
     ORDER BY home.city_id, population.residence_id
     FOR UPDATE OF population`,
  );
  const { rows: individualRows } = await client.query<ExtraordinaryResidentRow>(
    `SELECT id, city_id, residence_id, name, age, status, education_level,
            qualification::float8 AS qualification, is_founder
     FROM extraordinary_residents
     ORDER BY city_id, id
     FOR UPDATE`,
  );
  const cityIds = [...new Set([
    ...groupRows.map((group) => group.city_id),
    ...individualRows.map((person) => person.city_id),
  ])];
  const studyingPopulationByCity = new Map<string, Map<number, number>>();
  const studyingExtraordinaryResidentIds = new Set<string>();
  if ([...studyingPromotionRateByCity.values()].some((rate) => rate < 0.09)) {
    const { rows: studyingRows } = await client.query<{
      city_id: string;
      education_level: number;
      source_key: string;
      students: number;
    }>(
      `SELECT home.city_id, progress.education_level, progress.source_key,
              SUM(progress.students)::int AS students
       FROM school_student_progress progress
       JOIN all_buildings home ON home.id = progress.residence_id
       JOIN all_buildings school
         ON school.id = progress.school_id
        AND school.school_cycle_active = true
       WHERE progress.school_id IS NOT NULL
         AND home.status = 'completed'
       GROUP BY home.city_id, progress.education_level, progress.source_key`,
    );
    for (const row of studyingRows) {
      if (row.source_key.startsWith('person:')) {
        studyingExtraordinaryResidentIds.add(row.source_key.slice('person:'.length));
        continue;
      }
      const byEducationLevel = studyingPopulationByCity.get(row.city_id) ?? new Map<number, number>();
      byEducationLevel.set(
        row.education_level,
        (byEducationLevel.get(row.education_level) ?? 0) + row.students,
      );
      studyingPopulationByCity.set(row.city_id, byEducationLevel);
    }
  }
  for (const cityId of cityIds) {
    const cityGroups = mergeResidentGroups(
      groupRows
        .filter((group) => group.city_id === cityId)
        .map((group) => ({
          status: group.status,
          educationLevel: group.education_level as EducationLevel,
          people: group.people,
          averageQualification: group.average_qualification,
        })),
    );
    const promotionRate = studyingPromotionRateByCity.get(cityId) ?? 0.09;
    const transitionedGroups = transitionResidentGroups(
      cityGroups,
      Math.random,
      studyingPopulationByCity.get(cityId),
      promotionRate,
    );
    const { rows: residenceRows } = await client.query<{ id: string }>(
      `SELECT id FROM all_buildings
       WHERE city_id = $1 AND status = 'completed'
         AND building_type = ANY($2::text[])
       ORDER BY id LIMIT 1`,
      [cityId, RESIDENCE_TYPES],
    );
    const residenceId = residenceRows[0]?.id;
    if (!residenceId && transitionedGroups.some((group) => group.people > 0)) {
      throw new Error(`A cidade ${cityId} tem moradores sem residência concluída.`);
    }
    await client.query(
      `DELETE FROM resident_population_groups population
       USING all_buildings home
       WHERE home.id = population.residence_id AND home.city_id = $1`,
      [cityId],
    );
    if (residenceId) await persistGroups(client, residenceId, transitionedGroups);

    for (const person of individualRows.filter((resident) => resident.city_id === cityId)) {
      const age = person.age + 1;
      if (Math.random() < getExtraordinaryDeathRate(age)) {
        await client.query('DELETE FROM extraordinary_residents WHERE id = $1', [person.id]);
        await insertResidentGroup(
          client,
          person.residence_id,
          'dependent',
          0,
          1,
          5,
        );
        continue;
      }
      let status = person.status;
      let educationLevel = person.education_level;
      let qualification = person.qualification;
      const studyPromotionRate = studyingExtraordinaryResidentIds.has(person.id)
        ? promotionRate
        : 0.09;
      if (status === 'dependent' && Math.random() < studyPromotionRate) {
        status = 'active';
      } else if (status === 'active' && Math.random() < 0.015) {
        status = 'dependent';
        educationLevel = 0;
        qualification = 5;
      }
      await client.query(
        `UPDATE extraordinary_residents
         SET age = $2, status = $3, education_level = $4, qualification = $5,
             workplace_id = NULL
         WHERE id = $1`,
        [person.id, age, status, educationLevel, qualification],
      );
    }
  }
  return cityIds.length > 0;
}
