import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import {
  getBasketBreakdown,
  type CityProductSale,
  type SalesShop,
} from '../src/types/commerce.js';
import { RESIDENCES, type ResidenceType } from '../src/types/residence.js';
import {
  allocateSchoolEnrollmentShares,
  getPredictedSchoolGain,
  getSchoolAssociatedBenefit,
  SCHOOL_RULES,
  type SchoolBasketCosts,
  type SchoolEducationLevel,
  type SchoolType,
} from '../src/types/schools.js';

export interface SchoolSystemResidence {
  id: string;
  cityId: string;
  type: ResidenceType;
  x: number;
  y: number;
  averageIncome: number;
}

export interface SchoolSystemBuilding {
  id: string;
  cityId: string;
  ownerId: string;
  type: SchoolType;
  x: number;
  y: number;
  price: number;
  classSize: number;
  minimumStudentQualification: number;
}

interface StudentSource {
  key: string;
  residenceId: string;
  cityId: string;
  x: number;
  y: number;
  educationLevel: SchoolEducationLevel;
  students: number;
  averageQualification: number;
  individualId: string | null;
}

interface StudentCohort {
  id: string;
  sourceKey: string;
  residenceId: string;
  schoolId: string | null;
  educationLevel: SchoolEducationLevel;
  students: number;
  averageQualification: number;
  progressMonths: number;
  lastStudiedMonth: string | null;
}

interface SchoolWorkforce {
  teacherCount: number;
  averageTeacherQualification: number;
}

interface SchoolEnrollment {
  sourceKey: string;
  schoolId: string;
  students: number;
  associatedBenefit: number;
}

export interface SchoolSystemResult {
  revenueByOwner: Map<string, number>;
  studentCountBySchool: Map<string, number>;
  changed: boolean;
}

function getGroupSourceKey(residenceId: string, educationLevel: number): string {
  return `group:${residenceId}:${educationLevel}`;
}

function getIndividualSourceKey(individualId: string): string {
  return `person:${individualId}`;
}

function getSchoolBasketCosts(
  cityId: string,
  demandByProduct: ReadonlyMap<string, number>,
  averagePrices: ReadonlyMap<string, number>,
  shops: readonly Pick<SalesShop, 'cityId' | 'productId' | 'price'>[],
  history: readonly CityProductSale[],
): SchoolBasketCosts {
  const costs: SchoolBasketCosts = {
    food1: 0,
    food2: 0,
    food3: 0,
    food4: 0,
    goods1: 0,
    goods2: 0,
  };
  for (const product of getBasketBreakdown(
    cityId,
    demandByProduct,
    averagePrices,
    [...shops],
    [...history],
  )) {
    const contribution = product.basketContribution ?? 0;
    if (product.basketType === 'basic') costs.food1 += contribution;
    if (product.basketType === 'intermediate') costs.food2 += contribution;
    if (product.basketType === 'advanced') costs.food3 += contribution;
    if (product.basketType === 'noble') costs.food4 += contribution;
    if (product.basketType === 'goods') costs.goods1 += contribution;
    if (product.basketType === 'goodsIntermediate') costs.goods2 += contribution;
  }
  return costs;
}

async function getSchoolWorkforce(
  client: PoolClient,
  schools: readonly SchoolSystemBuilding[],
): Promise<Map<string, SchoolWorkforce>> {
  if (schools.length === 0) return new Map();
  const schoolIds = schools.map((school) => school.id);
  const { rows: assignments } = await client.query<{
    workplace_id: string;
    residence_id: string;
    count: number;
  }>(
    `SELECT workplace_id, residence_id, count
     FROM job_assignments
     WHERE workplace_id = ANY($1::uuid[])`,
    [schoolIds],
  );
  const { rows: qualificationRows } = await client.query<{
    residence_id: string;
    average_qualification: number;
  }>(
    `SELECT residence_id,
            (SUM(people * average_qualification) / NULLIF(SUM(people), 0))::float8
              AS average_qualification
     FROM resident_population_groups
     WHERE status = 'active'
     GROUP BY residence_id`,
  );
  const qualificationByResidence = new Map(
    qualificationRows.map((row) => [row.residence_id, row.average_qualification]),
  );
  const { rows: exceptionalRows } = await client.query<{
    workplace_id: string;
    residence_id: string;
    qualification: number;
  }>(
    `SELECT workplace_id, residence_id, qualification::float8 AS qualification
     FROM extraordinary_residents
     WHERE status = 'active'
       AND workplace_id = ANY($1::uuid[])`,
    [schoolIds],
  );
  const exceptionalByWorkplaceResidence = new Map<string, number>();
  const exceptionalQualificationByWorkplace = new Map<string, number>();
  for (const worker of exceptionalRows) {
    const key = `${worker.workplace_id}:${worker.residence_id}`;
    exceptionalByWorkplaceResidence.set(
      key,
      (exceptionalByWorkplaceResidence.get(key) ?? 0) + 1,
    );
    exceptionalQualificationByWorkplace.set(
      worker.workplace_id,
      (exceptionalQualificationByWorkplace.get(worker.workplace_id) ?? 0) +
        worker.qualification,
    );
  }

  const totals = new Map<string, { count: number; qualification: number }>();
  for (const assignment of assignments) {
    const current = totals.get(assignment.workplace_id) ?? { count: 0, qualification: 0 };
    const exceptionalCount =
      exceptionalByWorkplaceResidence.get(
        `${assignment.workplace_id}:${assignment.residence_id}`,
      ) ?? 0;
    const ordinaryCount = Math.max(0, assignment.count - exceptionalCount);
    current.count += assignment.count;
    current.qualification +=
      ordinaryCount * (qualificationByResidence.get(assignment.residence_id) ?? 0);
    totals.set(assignment.workplace_id, current);
  }
  for (const [workplaceId, qualification] of exceptionalQualificationByWorkplace) {
    const current = totals.get(workplaceId);
    if (current) current.qualification += qualification;
  }
  return new Map(
    [...totals].map(([schoolId, total]) => [
      schoolId,
      {
        teacherCount: total.count,
        averageTeacherQualification:
          total.count > 0 ? total.qualification / total.count : 0,
      },
    ]),
  );
}

async function loadStudentSources(
  client: PoolClient,
  cityIds: readonly string[],
): Promise<StudentSource[]> {
  const residenceTypes = Object.values(RESIDENCES)
    .filter((definition) => definition.kind === 'residence')
    .map((definition) => definition.type);
  const { rows: groups } = await client.query<{
    residence_id: string;
    city_id: string;
    building_type: ResidenceType;
    tile_x: number;
    tile_y: number;
    education_level: number;
    people: number;
    average_qualification: number;
  }>(
    `SELECT population.residence_id, home.city_id, home.building_type,
            home.tile_x, home.tile_y, population.education_level, population.people,
            population.average_qualification::float8 AS average_qualification
     FROM resident_population_groups population
     JOIN all_buildings home ON home.id = population.residence_id
     WHERE home.city_id = ANY($1::uuid[])
       AND home.status = 'completed'
       AND home.building_type = ANY($2::text[])
       AND population.status = 'dependent'
       AND population.education_level BETWEEN 0 AND 3`,
    [cityIds, residenceTypes],
  );
  const { rows: individuals } = await client.query<{
    id: string;
    residence_id: string;
    city_id: string;
    building_type: ResidenceType;
    tile_x: number;
    tile_y: number;
    education_level: number;
    qualification: number;
  }>(
    `SELECT person.id, person.residence_id, home.city_id, home.building_type,
            home.tile_x, home.tile_y, person.education_level,
            person.qualification::float8 AS qualification
     FROM extraordinary_residents person
     JOIN all_buildings home ON home.id = person.residence_id
     WHERE person.city_id = ANY($1::uuid[])
       AND home.status = 'completed'
       AND home.building_type = ANY($2::text[])
       AND person.status = 'dependent'
       AND person.education_level BETWEEN 0 AND 3`,
    [cityIds, residenceTypes],
  );
  const sources: StudentSource[] = groups.map((group) => ({
    key: getGroupSourceKey(group.residence_id, group.education_level),
    residenceId: group.residence_id,
    cityId: group.city_id,
    x: group.tile_x + RESIDENCES[group.building_type].width / 2,
    y: group.tile_y + RESIDENCES[group.building_type].height / 2,
    educationLevel: group.education_level as SchoolEducationLevel,
    students: group.people,
    averageQualification: group.average_qualification,
    individualId: null,
  }));
  sources.push(...individuals.map((person) => ({
    key: getIndividualSourceKey(person.id),
    residenceId: person.residence_id,
    cityId: person.city_id,
    x: person.tile_x + RESIDENCES[person.building_type].width / 2,
    y: person.tile_y + RESIDENCES[person.building_type].height / 2,
    educationLevel: person.education_level as SchoolEducationLevel,
    students: 1,
    averageQualification: person.qualification,
    individualId: person.id,
  })));
  return sources;
}

async function loadCohorts(
  client: PoolClient,
  residenceIds: readonly string[],
): Promise<StudentCohort[]> {
  if (residenceIds.length === 0) return [];
  const { rows } = await client.query<{
    id: string;
    source_key: string;
    residence_id: string;
    school_id: string | null;
    education_level: SchoolEducationLevel;
    students: number;
    average_qualification: number;
    progress_months: number;
    last_studied_month: string | null;
  }>(
    `SELECT id, source_key, residence_id, school_id, education_level, students,
            average_qualification::float8 AS average_qualification, progress_months,
            to_char(last_studied_month, 'YYYY-MM-DD') AS last_studied_month
     FROM school_student_progress
     WHERE residence_id = ANY($1::uuid[])
     ORDER BY source_key, progress_months DESC, id`,
    [residenceIds],
  );
  return rows.map((row) => ({
    id: row.id,
    sourceKey: row.source_key,
    residenceId: row.residence_id,
    schoolId: row.school_id,
    educationLevel: row.education_level,
    students: row.students,
    averageQualification: row.average_qualification,
    progressMonths: row.progress_months,
    lastStudiedMonth: row.last_studied_month,
  }));
}

function synchronizeStudentCohorts(
  sources: readonly StudentSource[],
  existing: readonly StudentCohort[],
): StudentCohort[] {
  const sourceByKey = new Map(sources.map((source) => [source.key, source]));
  const bySource = new Map<string, StudentCohort[]>();
  for (const cohort of existing) {
    if (!sourceByKey.has(cohort.sourceKey)) continue;
    const cohorts = bySource.get(cohort.sourceKey) ?? [];
    cohorts.push(cohort);
    bySource.set(cohort.sourceKey, cohorts);
  }
  const synchronized: StudentCohort[] = [];
  for (const source of sources) {
    const cohorts = [...(bySource.get(source.key) ?? [])].sort(
      (first, second) =>
        second.progressMonths - first.progressMonths ||
        first.id.localeCompare(second.id),
    );
    let remaining = source.students;
    for (const cohort of cohorts) {
      if (remaining <= 0) break;
      const students = Math.min(remaining, cohort.students);
      if (students <= 0) continue;
      synchronized.push({
        ...cohort,
        residenceId: source.residenceId,
        educationLevel: source.educationLevel,
        students,
      });
      remaining -= students;
    }
    if (remaining > 0) {
      synchronized.push({
        id: randomUUID(),
        sourceKey: source.key,
        residenceId: source.residenceId,
        schoolId: null,
        educationLevel: source.educationLevel,
        students: remaining,
        averageQualification: source.averageQualification,
        progressMonths: 0,
        lastStudiedMonth: null,
      });
    }
  }
  return synchronized;
}

async function graduateStudents(
  client: PoolClient,
  cohorts: StudentCohort[],
  schools: readonly SchoolSystemBuilding[],
  workforceBySchool: ReadonlyMap<string, SchoolWorkforce>,
): Promise<StudentCohort[]> {
  const schoolsById = new Map(schools.map((school) => [school.id, school]));
  const graduatingBySource = new Map<
    string,
    { source: StudentSource; graduates: { cohort: StudentCohort; newQualification: number }[] }
  >();
  const sourcesByKey = new Map(
    (await loadStudentSources(client, [...new Set(schools.map((school) => school.cityId))]))
      .map((source) => [source.key, source]),
  );
  const remainingCohorts: StudentCohort[] = [];
  for (const cohort of cohorts) {
    const school = cohort.schoolId ? schoolsById.get(cohort.schoolId) : undefined;
    const workforce = cohort.schoolId ? workforceBySchool.get(cohort.schoolId) : undefined;
    if (
      !school ||
      !workforce ||
      workforce.teacherCount <= 0 ||
      cohort.progressMonths < SCHOOL_RULES[school.type].cycleYears * 12
    ) {
      remainingCohorts.push(cohort);
      continue;
    }
    const source = sourcesByKey.get(cohort.sourceKey);
    if (!source) continue;
    const newQualification =
      cohort.averageQualification +
      getPredictedSchoolGain(
        school.type,
        workforce.averageTeacherQualification,
        cohort.averageQualification,
        school.classSize,
      );
    const graduation = graduatingBySource.get(cohort.sourceKey) ?? { source, graduates: [] };
    graduation.graduates.push({ cohort, newQualification });
    graduatingBySource.set(cohort.sourceKey, graduation);
  }
  if (graduatingBySource.size === 0) return cohorts;

  const transferred: StudentCohort[] = [];
  const commonGroupUpdates: {
    residenceId: string;
    educationLevel: number;
    remainingStudents: number;
    remainingQualification: number;
    graduatedStudents: number;
    graduatedQualification: number;
  }[] = [];
  for (const { source, graduates } of graduatingBySource.values()) {
    const graduatedIds = new Set(graduates.map(({ cohort }) => cohort.id));
    const sourceRemaining = cohorts.filter(
      (cohort) => cohort.sourceKey === source.key && !graduatedIds.has(cohort.id),
    );
    const graduatedStudents = graduates.reduce(
      (total, { cohort }) => total + cohort.students,
      0,
    );
    const graduatedQualification = graduates.reduce(
      (total, { cohort, newQualification }) =>
        total + cohort.students * newQualification,
      0,
    ) / graduatedStudents;

    if (source.individualId) {
      const graduate = graduates[0];
      await client.query(
        `UPDATE extraordinary_residents
         SET education_level = $2, qualification = $3
         WHERE id = $1 AND status = 'dependent'`,
        [
          source.individualId,
          source.educationLevel + 1,
          graduate.newQualification,
        ],
      );
      if (source.educationLevel < 3) {
        transferred.push({
          id: randomUUID(),
          sourceKey: getIndividualSourceKey(source.individualId),
          residenceId: source.residenceId,
          schoolId: null,
          educationLevel: (source.educationLevel + 1) as SchoolEducationLevel,
          students: 1,
          averageQualification: graduate.newQualification,
          progressMonths: 0,
          lastStudiedMonth: null,
        });
      }
    } else {
      const remainingStudents = sourceRemaining.reduce(
        (total, cohort) => total + cohort.students,
        0,
      );
      const remainingQualification = remainingStudents > 0
        ? sourceRemaining.reduce(
            (total, cohort) => total + cohort.students * cohort.averageQualification,
            0,
          ) / remainingStudents
        : 0;
      commonGroupUpdates.push({
        residenceId: source.residenceId,
        educationLevel: source.educationLevel,
        remainingStudents,
        remainingQualification,
        graduatedStudents,
        graduatedQualification,
      });
      if (source.educationLevel < 3) {
        transferred.push({
          id: randomUUID(),
          sourceKey: getGroupSourceKey(source.residenceId, source.educationLevel + 1),
          residenceId: source.residenceId,
          schoolId: null,
          educationLevel: (source.educationLevel + 1) as SchoolEducationLevel,
          students: graduatedStudents,
          averageQualification: graduatedQualification,
          progressMonths: 0,
          lastStudiedMonth: null,
        });
      }
    }
  }

  for (const update of commonGroupUpdates) {
    if (update.remainingStudents === 0) {
      await client.query(
        `DELETE FROM resident_population_groups
         WHERE residence_id = $1 AND status = 'dependent' AND education_level = $2`,
        [update.residenceId, update.educationLevel],
      );
    } else {
      await client.query(
        `UPDATE resident_population_groups
         SET people = $3, average_qualification = $4
         WHERE residence_id = $1 AND status = 'dependent' AND education_level = $2`,
        [
          update.residenceId,
          update.educationLevel,
          update.remainingStudents,
          update.remainingQualification,
        ],
      );
    }
    if (update.educationLevel < 4) {
      await client.query(
        `INSERT INTO resident_population_groups
           (residence_id, status, education_level, people, average_qualification)
         VALUES ($1, 'dependent', $2, $3, $4)
         ON CONFLICT (residence_id, status, education_level)
         DO UPDATE SET
           average_qualification =
             (resident_population_groups.people * resident_population_groups.average_qualification +
              EXCLUDED.people * EXCLUDED.average_qualification) /
             (resident_population_groups.people + EXCLUDED.people),
           people = resident_population_groups.people + EXCLUDED.people`,
        [
          update.residenceId,
          update.educationLevel + 1,
          update.graduatedStudents,
          update.graduatedQualification,
        ],
      );
    } else {
      await client.query(
        `INSERT INTO resident_population_groups
           (residence_id, status, education_level, people, average_qualification)
         VALUES ($1, 'dependent', 4, $2, $3)
         ON CONFLICT (residence_id, status, education_level)
         DO UPDATE SET
           average_qualification =
             (resident_population_groups.people * resident_population_groups.average_qualification +
              EXCLUDED.people * EXCLUDED.average_qualification) /
             (resident_population_groups.people + EXCLUDED.people),
           people = resident_population_groups.people + EXCLUDED.people`,
        [
          update.residenceId,
          update.graduatedStudents,
          update.graduatedQualification,
        ],
      );
    }
  }
  return [
    ...remainingCohorts.filter(
      (cohort) => !graduatingBySource.has(cohort.sourceKey),
    ),
    ...cohorts.filter(
      (cohort) =>
        graduatingBySource.has(cohort.sourceKey) &&
        !graduatingBySource.get(cohort.sourceKey)?.graduates.some(
          ({ cohort: graduate }) => graduate.id === cohort.id,
        ),
    ),
    ...transferred,
  ];
}

function allocateSchoolEnrollments(
  sources: readonly StudentSource[],
  schools: readonly SchoolSystemBuilding[],
  workforceBySchool: ReadonlyMap<string, SchoolWorkforce>,
  residenceById: ReadonlyMap<string, SchoolSystemResidence>,
  basketCostsByCity: ReadonlyMap<string, SchoolBasketCosts>,
): SchoolEnrollment[] {
  const remainingSeats = new Map(
    schools.map((school) => [
      school.id,
      (workforceBySchool.get(school.id)?.teacherCount ?? 0) * school.classSize,
    ]),
  );
  const proposals = sources.map((source) => {
    const residence = residenceById.get(source.residenceId);
    const basketCosts = basketCostsByCity.get(source.cityId);
    if (!residence || !basketCosts) return { source, options: [] };
    const options = schools.flatMap((school) => {
      if (
        school.cityId !== source.cityId ||
        SCHOOL_RULES[school.type].educationLevel !== source.educationLevel ||
        source.averageQualification < school.minimumStudentQualification
      ) return [];
      const workforce = workforceBySchool.get(school.id);
      if (!workforce || workforce.teacherCount <= 0) return [];
      const schoolDefinition = RESIDENCES[school.type];
      const distance = Math.hypot(
        school.x + schoolDefinition.width / 2 - source.x,
        school.y + schoolDefinition.height / 2 - source.y,
      );
      const associatedBenefit = getSchoolAssociatedBenefit({
        type: school.type,
        teacherQualification: workforce.averageTeacherQualification,
        studentQualification: source.averageQualification,
        classSize: school.classSize,
        averageIncome: residence.averageIncome,
        schoolPrice: school.price,
        distance,
        basketCosts,
      });
      return associatedBenefit > 0
        ? [{ schoolId: school.id, associatedBenefit }]
        : [];
    });
    return { source, options };
  }).sort((first, second) => {
    const firstMaximum = Math.max(0, ...first.options.map((option) => option.associatedBenefit));
    const secondMaximum = Math.max(0, ...second.options.map((option) => option.associatedBenefit));
    return secondMaximum - firstMaximum || first.source.key.localeCompare(second.source.key);
  });

  const enrollments: SchoolEnrollment[] = [];
  for (const { source, options } of proposals) {
    const shares = allocateSchoolEnrollmentShares(source.students, options).sort(
      (first, second) =>
        second.associatedBenefit - first.associatedBenefit ||
        first.schoolId.localeCompare(second.schoolId),
    );
    for (const share of shares) {
      const seats = remainingSeats.get(share.schoolId) ?? 0;
      const students = Math.min(seats, share.students);
      if (students <= 0) continue;
      remainingSeats.set(share.schoolId, seats - students);
      enrollments.push({
        sourceKey: source.key,
        schoolId: share.schoolId,
        students,
        associatedBenefit: share.associatedBenefit,
      });
    }
  }
  return enrollments;
}

function rebalanceCohorts(
  sources: readonly StudentSource[],
  cohorts: readonly StudentCohort[],
  enrollments: readonly SchoolEnrollment[],
): StudentCohort[] {
  const cohortsBySource = new Map<string, StudentCohort[]>();
  for (const cohort of cohorts) {
    const list = cohortsBySource.get(cohort.sourceKey) ?? [];
    list.push(cohort);
    cohortsBySource.set(cohort.sourceKey, list);
  }
  const enrollmentsBySource = new Map<string, SchoolEnrollment[]>();
  for (const enrollment of enrollments) {
    const list = enrollmentsBySource.get(enrollment.sourceKey) ?? [];
    list.push(enrollment);
    enrollmentsBySource.set(enrollment.sourceKey, list);
  }
  const result: StudentCohort[] = [];
  for (const source of sources) {
    const available = [...(cohortsBySource.get(source.key) ?? [])].sort(
      (first, second) =>
        second.progressMonths - first.progressMonths ||
        first.id.localeCompare(second.id),
    );
    const bins: { schoolId: string | null; students: number }[] =
      [...(enrollmentsBySource.get(source.key) ?? [])]
      .sort(
        (first, second) =>
          second.associatedBenefit - first.associatedBenefit ||
          first.schoolId.localeCompare(second.schoolId),
      )
      .map((enrollment) => ({
        schoolId: enrollment.schoolId,
        students: enrollment.students,
      }));
    const enrolledCount = bins.reduce((total, bin) => total + bin.students, 0);
    if (source.students > enrolledCount) {
      bins.push({ schoolId: null, students: source.students - enrolledCount });
    }
    let cohortIndex = 0;
    let cohortRemaining = available[0]?.students ?? 0;
    for (const bin of bins) {
      let binRemaining = bin.students;
      while (binRemaining > 0 && cohortIndex < available.length) {
        const cohort = available[cohortIndex];
        const students = Math.min(binRemaining, cohortRemaining);
        result.push({
          ...cohort,
          id: students === cohort.students ? cohort.id : randomUUID(),
          residenceId: source.residenceId,
          educationLevel: source.educationLevel,
          schoolId: bin.schoolId,
          students,
        });
        binRemaining -= students;
        cohortRemaining -= students;
        if (cohortRemaining === 0) {
          cohortIndex += 1;
          cohortRemaining = available[cohortIndex]?.students ?? 0;
        }
      }
    }
  }
  return result;
}

async function persistCohorts(
  client: PoolClient,
  residenceIds: readonly string[],
  cohorts: readonly StudentCohort[],
): Promise<void> {
  if (residenceIds.length === 0) return;
  await client.query(
    'DELETE FROM school_student_progress WHERE residence_id = ANY($1::uuid[])',
    [residenceIds],
  );
  if (cohorts.length === 0) return;
  await client.query(
    `INSERT INTO school_student_progress
       (id, source_key, residence_id, school_id, education_level, students,
        average_qualification, progress_months, last_studied_month)
     SELECT batch.id, batch.source_key, batch.residence_id, batch.school_id,
            batch.education_level, batch.students, batch.average_qualification,
            batch.progress_months, batch.last_studied_month
     FROM UNNEST(
       $1::uuid[], $2::text[], $3::uuid[], $4::uuid[], $5::smallint[],
       $6::integer[], $7::double precision[], $8::integer[], $9::date[]
     ) AS batch(
       id, source_key, residence_id, school_id, education_level, students,
       average_qualification, progress_months, last_studied_month
     )`,
    [
      cohorts.map((cohort) => cohort.id),
      cohorts.map((cohort) => cohort.sourceKey),
      cohorts.map((cohort) => cohort.residenceId),
      cohorts.map((cohort) => cohort.schoolId),
      cohorts.map((cohort) => cohort.educationLevel),
      cohorts.map((cohort) => cohort.students),
      cohorts.map((cohort) => cohort.averageQualification),
      cohorts.map((cohort) => cohort.progressMonths),
      cohorts.map((cohort) => cohort.lastStudiedMonth),
    ],
  );
}

export async function runSchoolSystem(
  client: PoolClient,
  input: {
    day: string;
    schools: readonly SchoolSystemBuilding[];
    residences: readonly SchoolSystemResidence[];
    demandByProduct: ReadonlyMap<string, number>;
    averagePrices: ReadonlyMap<string, number>;
    shops: readonly Pick<SalesShop, 'cityId' | 'productId' | 'price'>[];
    history: readonly CityProductSale[];
  },
): Promise<SchoolSystemResult> {
  const { day, schools, residences, demandByProduct, averagePrices, shops, history } = input;
  const cityIds = [...new Set(schools.map((school) => school.cityId))];
  if (cityIds.length === 0) {
    return { revenueByOwner: new Map(), studentCountBySchool: new Map(), changed: false };
  }
  const residenceById = new Map(residences.map((residence) => [residence.id, residence]));
  const residenceIds = residences
    .filter((residence) => cityIds.includes(residence.cityId))
    .map((residence) => residence.id);
  const schoolById = new Map(schools.map((school) => [school.id, school]));
  const workforceBySchool = await getSchoolWorkforce(client, schools);
  const sources = await loadStudentSources(client, cityIds);
  let cohorts = synchronizeStudentCohorts(
    sources,
    await loadCohorts(client, residenceIds),
  );
  if (day.slice(8, 10) === '01') {
    const currentMonth = `${day.slice(0, 7)}-01`;
    cohorts = cohorts.map((cohort) =>
      cohort.schoolId && (!cohort.lastStudiedMonth || cohort.lastStudiedMonth < currentMonth)
        ? {
            ...cohort,
            progressMonths: cohort.progressMonths + 1,
            lastStudiedMonth: currentMonth,
          }
        : cohort,
    );
  }
  cohorts = await graduateStudents(client, cohorts, schools, workforceBySchool);
  const refreshedSources = await loadStudentSources(client, cityIds);
  cohorts = synchronizeStudentCohorts(refreshedSources, cohorts);
  const sourcesByKey = new Map(refreshedSources.map((source) => [source.key, source]));
  for (const cohort of cohorts) {
    if (!cohort.schoolId) continue;
    const source = sourcesByKey.get(cohort.sourceKey);
    const school = schoolById.get(cohort.schoolId);
    if (!source || !school || cohort.educationLevel > 3) {
      cohort.schoolId = null;
    }
  }

  const basketCostsByCity = new Map(
    cityIds.map((cityId) => [
      cityId,
      getSchoolBasketCosts(cityId, demandByProduct, averagePrices, shops, history),
    ]),
  );
  const enrollments = allocateSchoolEnrollments(
    refreshedSources,
    schools,
    workforceBySchool,
    residenceById,
    basketCostsByCity,
  );
  const balancedCohorts = rebalanceCohorts(refreshedSources, cohorts, enrollments);
  await persistCohorts(client, residenceIds, balancedCohorts);

  const studentCountBySchool = new Map<string, number>();
  for (const enrollment of enrollments) {
    studentCountBySchool.set(
      enrollment.schoolId,
      (studentCountBySchool.get(enrollment.schoolId) ?? 0) + enrollment.students,
    );
  }
  const revenueByOwner = new Map<string, number>();
  for (const school of schools) {
    const students = studentCountBySchool.get(school.id) ?? 0;
    const revenue = Math.round(students * school.price * 100) / 100;
    if (revenue > 0) {
      revenueByOwner.set(
        school.ownerId,
        Math.round(((revenueByOwner.get(school.ownerId) ?? 0) + revenue) * 100) / 100,
      );
    }
  }
  await client.query(
    `INSERT INTO school_daily_history (school_id, day, students, fee_revenue, teacher_count)
     SELECT batch.school_id, $1::date, batch.students, batch.fee_revenue, batch.teacher_count
     FROM UNNEST($2::uuid[], $3::integer[], $4::numeric[], $5::integer[])
       AS batch(school_id, students, fee_revenue, teacher_count)
     ON CONFLICT (school_id, day)
     DO UPDATE SET students = EXCLUDED.students,
                   fee_revenue = EXCLUDED.fee_revenue,
                   teacher_count = EXCLUDED.teacher_count`,
    [
      day,
      schools.map((school) => studentCountBySchool.get(school.id) ?? 0),
      schools.map((school) =>
        Math.round((studentCountBySchool.get(school.id) ?? 0) * school.price * 100) / 100,
      ),
      schools.map((school) => workforceBySchool.get(school.id)?.teacherCount ?? 0),
    ],
  );
  return { revenueByOwner, studentCountBySchool, changed: true };
}
