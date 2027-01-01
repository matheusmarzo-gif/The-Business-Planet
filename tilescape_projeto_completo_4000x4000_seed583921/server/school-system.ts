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
  getCompletedSchoolMonths,
  getPredictedSchoolGain,
  getSchoolAssociatedBenefit,
  SCHOOL_RULES,
  summarizeSchoolClassProgress,
  type SchoolBasketCosts,
  type SchoolEnrollmentSimulation,
  type SchoolEducationLevel,
  type SchoolType,
} from '../src/types/schools.js';
import { MUNICIPAL_SUBSIDIZED_BOOKS_QA_PER_CYCLE } from '../src/types/municipalLaws.js';

export interface SchoolSystemResidence {
  id: string;
  cityId: string;
  ownerId?: string;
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
  cycleActive: boolean;
  classCount: number;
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
  classIndex: number;
  teacherQualification: number | null;
  progressMonths: number;
  lastStudiedMonth: string | null;
}

interface SchoolClassProgress {
  schoolId: string;
  classIndex: number;
  cycleStartedAt: string;
  progressMonths: number;
  elapsedDays: number;
  studentDays: number;
  accumulatedPersonQa: number;
  lastProcessedDay: string;
}

interface SchoolTeacher {
  qualification: number;
  extraordinaryResidentId: string | null;
}

interface SchoolWorkforce {
  teacherCount: number;
  averageTeacherQualification: number;
  teachers: SchoolTeacher[];
}

interface SchoolEnrollment {
  sourceKey: string;
  schoolId: string;
  classIndex: number;
  teacherQualification: number;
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
    residence_id: string | null;
    temporary_worker_qualification: number | null;
    count: number;
  }>(
    `SELECT workplace_id, residence_id, temporary_worker_qualification, count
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
    id: string;
    workplace_id: string;
    residence_id: string;
    qualification: number;
  }>(
    `SELECT person.id, person.workplace_id, person.residence_id,
            person.qualification::float8 AS qualification
     FROM extraordinary_residents person
     WHERE status = 'active'
       AND person.workplace_id = ANY($1::uuid[])
     ORDER BY person.workplace_id, person.residence_id, person.qualification DESC, person.id`,
    [schoolIds],
  );
  const exceptionalTeachersByWorkplaceResidence = new Map<string, SchoolTeacher[]>();
  for (const worker of exceptionalRows) {
    const key = `${worker.workplace_id}:${worker.residence_id}`;
    const teachers = exceptionalTeachersByWorkplaceResidence.get(key) ?? [];
    teachers.push({
      qualification: worker.qualification,
      extraordinaryResidentId: worker.id,
    });
    exceptionalTeachersByWorkplaceResidence.set(key, teachers);
  }

  const teachersByWorkplace = new Map(
    schoolIds.map((schoolId) => [schoolId, [] as SchoolTeacher[]]),
  );
  for (const assignment of assignments) {
    const teachers = teachersByWorkplace.get(assignment.workplace_id);
    if (!teachers) continue;
    if (assignment.residence_id === null) {
      for (let index = 0; index < assignment.count; index += 1) {
        teachers.push({
          qualification: assignment.temporary_worker_qualification ?? 0,
          extraordinaryResidentId: null,
        });
      }
      continue;
    }
    const exceptional = exceptionalTeachersByWorkplaceResidence.get(
      `${assignment.workplace_id}:${assignment.residence_id}`,
    ) ?? [];
    const exceptionalCount = Math.min(assignment.count, exceptional.length);
    const ordinaryCount = Math.max(0, assignment.count - exceptionalCount);
    const ordinaryQualification = qualificationByResidence.get(assignment.residence_id) ?? 0;
    for (let index = 0; index < ordinaryCount; index += 1) {
      teachers.push({ qualification: ordinaryQualification, extraordinaryResidentId: null });
    }
    teachers.push(...exceptional.slice(0, exceptionalCount));
  }
  return new Map(
    [...teachersByWorkplace].map(([schoolId, teachers]) => {
      teachers.sort(
        (first, second) =>
          second.qualification - first.qualification ||
          (first.extraordinaryResidentId ?? '').localeCompare(
            second.extraordinaryResidentId ?? '',
          ),
      );
      return [
        schoolId,
        {
          teacherCount: teachers.length,
          averageTeacherQualification:
            teachers.length > 0
              ? teachers.reduce((total, teacher) => total + teacher.qualification, 0) /
                teachers.length
              : 0,
          teachers,
        },
      ];
    }),
  );
}

async function loadStudentSources(
  client: PoolClient,
  cityIds: readonly string[],
): Promise<StudentSource[]> {
  const residenceTypes = Object.values(RESIDENCES)
    .filter(
      (definition) =>
        definition.kind === 'residence' && definition.allowResidentEducation !== false,
    )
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
    class_index: number;
    teacher_qualification: number | null;
  }>(
    `SELECT id, source_key, residence_id, school_id, education_level, students,
            average_qualification::float8 AS average_qualification, class_index,
            teacher_qualification::float8 AS teacher_qualification
     FROM school_student_progress
     WHERE residence_id = ANY($1::uuid[])
     ORDER BY source_key, id`,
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
    classIndex: row.class_index,
    teacherQualification: row.teacher_qualification,
    progressMonths: 0,
    lastStudiedMonth: null,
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
    const sourceStartIndex = synchronized.length;
    const cohorts = [...(bySource.get(source.key) ?? [])].sort(
      (first, second) => first.id.localeCompare(second.id),
    );
    let remaining = source.students;
    let assignedQualification = 0;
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
      assignedQualification += students * cohort.averageQualification;
      remaining -= students;
    }
    const sourceQualification = source.students * source.averageQualification;
    if (assignedQualification > sourceQualification && assignedQualification > 0) {
      const qualificationScale = sourceQualification / assignedQualification;
      for (let index = sourceStartIndex; index < synchronized.length; index += 1) {
        synchronized[index] = {
          ...synchronized[index],
          averageQualification:
            synchronized[index].averageQualification * qualificationScale,
        };
      }
      assignedQualification = sourceQualification;
    } else if (remaining === 0 && assignedQualification === 0 && sourceQualification > 0) {
      for (let index = sourceStartIndex; index < synchronized.length; index += 1) {
        synchronized[index] = {
          ...synchronized[index],
          averageQualification: source.averageQualification,
        };
      }
      assignedQualification = sourceQualification;
    }
    if (remaining > 0) {
      synchronized.push({
        id: randomUUID(),
        sourceKey: source.key,
        residenceId: source.residenceId,
        schoolId: null,
        educationLevel: source.educationLevel,
        students: remaining,
        averageQualification: Math.max(
          0,
          (sourceQualification - assignedQualification) / remaining,
        ),
        classIndex: 0,
        teacherQualification: 0,
        progressMonths: 0,
        lastStudiedMonth: null,
      });
    }
  }
  return synchronized;
}

function allocateGraduatesProportionally(
  graduates: number,
  cohorts: readonly StudentCohort[],
): number[] {
  const totalStudents = cohorts.reduce((total, cohort) => total + cohort.students, 0);
  if (graduates <= 0 || totalStudents <= 0) return cohorts.map(() => 0);
  const allocations = cohorts.map((cohort) => {
    const exactCount = (graduates * cohort.students) / totalStudents;
    return {
      count: Math.floor(exactCount),
      remainder: exactCount % 1,
      cohort,
    };
  });
  let remaining = graduates - allocations.reduce((total, allocation) => total + allocation.count, 0);
  const remainderOrder = allocations
    .map((allocation, index) => ({ index, ...allocation }))
    .sort((first, second) =>
      second.remainder - first.remainder ||
      first.cohort.sourceKey.localeCompare(second.cohort.sourceKey) ||
      first.cohort.id.localeCompare(second.cohort.id),
    );
  for (const allocation of remainderOrder) {
    if (remaining <= 0) break;
    if (allocations[allocation.index].count >= allocations[allocation.index].cohort.students) {
      continue;
    }
    allocations[allocation.index].count += 1;
    remaining -= 1;
  }
  return allocations.map((allocation) => allocation.count);
}

async function graduateStudents(
  client: PoolClient,
  cohorts: readonly StudentCohort[],
  schools: readonly SchoolSystemBuilding[],
  classProgressByKey: ReadonlyMap<string, SchoolClassProgress>,
  completedClassKeys: ReadonlySet<string>,
): Promise<StudentCohort[]> {
  if (completedClassKeys.size === 0) return [...cohorts];
  const sourcesByKey = new Map(
    (await loadStudentSources(client, [...new Set(schools.map((school) => school.cityId))]))
      .map((source) => [source.key, source]),
  );
  const completedClasses = new Map<string, StudentCohort[]>();
  for (const cohort of cohorts) {
    if (!cohort.schoolId) continue;
    const key = `${cohort.schoolId}:${cohort.classIndex}`;
    if (!completedClassKeys.has(key)) continue;
    const classCohorts = completedClasses.get(key) ?? [];
    classCohorts.push(cohort);
    completedClasses.set(key, classCohorts);
  }

  const graduatedBySource = new Map<string, {
    source: StudentSource;
    students: number;
    originalQualificationTotal: number;
    graduatedQualificationTotal: number;
  }>();
  for (const [classKey, classCohorts] of completedClasses) {
    const progress = classProgressByKey.get(classKey);
    if (!progress) continue;
    const { averageClassSize, qaAcquired } = summarizeSchoolClassProgress(
      progress.elapsedDays,
      progress.studentDays,
      progress.accumulatedPersonQa,
    );
    const studentsInClass = classCohorts.reduce(
      (total, cohort) => total + cohort.students,
      0,
    );
    const graduateCount = Math.min(studentsInClass, Math.round(averageClassSize));
    const graduateCounts = allocateGraduatesProportionally(graduateCount, classCohorts);
    for (const [index, cohort] of classCohorts.entries()) {
      const students = graduateCounts[index];
      if (students <= 0) continue;
      const source = sourcesByKey.get(cohort.sourceKey);
      if (!source) continue;
      const graduatedQualification = cohort.averageQualification + qaAcquired;
      if (source.individualId) {
        await client.query(
          `UPDATE extraordinary_residents
           SET education_level = $2, qualification = $3,
               status = $4
           WHERE id = $1 AND status = 'dependent'`,
          [
            source.individualId,
            source.educationLevel + 1,
            graduatedQualification,
            source.educationLevel === 3 ? 'active' : 'dependent',
          ],
        );
        continue;
      }
      const graduation = graduatedBySource.get(source.key) ?? {
        source,
        students: 0,
        originalQualificationTotal: 0,
        graduatedQualificationTotal: 0,
      };
      graduation.students += students;
      graduation.originalQualificationTotal += students * cohort.averageQualification;
      graduation.graduatedQualificationTotal += students * graduatedQualification;
      graduatedBySource.set(source.key, graduation);
    }
  }

  for (const { source, students, originalQualificationTotal, graduatedQualificationTotal }
    of graduatedBySource.values()) {
    const remainingStudents = source.students - students;
    if (remainingStudents === 0) {
      await client.query(
        `DELETE FROM resident_population_groups
         WHERE residence_id = $1 AND status = 'dependent' AND education_level = $2`,
        [source.residenceId, source.educationLevel],
      );
    } else {
      const remainingQualification = (
        source.students * source.averageQualification - originalQualificationTotal
      ) / remainingStudents;
      await client.query(
        `UPDATE resident_population_groups
         SET people = $3, average_qualification = $4
         WHERE residence_id = $1 AND status = 'dependent' AND education_level = $2`,
        [
          source.residenceId,
          source.educationLevel,
          remainingStudents,
          remainingQualification,
        ],
      );
    }
    const graduatedQualification = graduatedQualificationTotal / students;
    await client.query(
      `INSERT INTO resident_population_groups
         (residence_id, status, education_level, people, average_qualification)
       VALUES ($1, $5, $2, $3, $4)
       ON CONFLICT (residence_id, status, education_level)
       DO UPDATE SET
         average_qualification =
           (resident_population_groups.people * resident_population_groups.average_qualification +
            EXCLUDED.people * EXCLUDED.average_qualification) /
           (resident_population_groups.people + EXCLUDED.people),
         people = resident_population_groups.people + EXCLUDED.people`,
      [
        source.residenceId,
        source.educationLevel + 1,
        students,
        graduatedQualification,
        source.educationLevel === 3 ? 'active' : 'dependent',
      ],
    );
  }

  await client.query(
    `DELETE FROM school_cycle_class_progress
     WHERE (school_id, class_index) IN (
       SELECT batch.school_id, batch.class_index
       FROM UNNEST($1::uuid[], $2::smallint[]) AS batch(school_id, class_index)
     )`,
    [
      [...completedClassKeys].map((key) => key.slice(0, key.lastIndexOf(':'))),
      [...completedClassKeys].map((key) => Number(key.slice(key.lastIndexOf(':') + 1))),
    ],
  );
  return cohorts.filter(
    (cohort) =>
      !cohort.schoolId ||
      !completedClassKeys.has(`${cohort.schoolId}:${cohort.classIndex}`),
  );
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
      (workforceBySchool.get(school.id)?.teachers ?? []).map(() => school.classSize),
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
        sameOwner: residence.ownerId !== undefined && residence.ownerId === school.ownerId,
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
    const availableOptions = options.flatMap((option) => {
      const availableSeats = (remainingSeats.get(option.schoolId) ?? []).reduce(
        (total, seats) => total + seats,
        0,
      );
      return availableSeats > 0 ? [{ ...option, availableSeats }] : [];
    });
    const shares = allocateSchoolEnrollmentShares(source.students, availableOptions).sort(
      (first, second) =>
        second.associatedBenefit - first.associatedBenefit ||
        first.schoolId.localeCompare(second.schoolId),
    );
    for (const share of shares) {
      const teachers = workforceBySchool.get(share.schoolId)?.teachers ?? [];
      const classSeats = remainingSeats.get(share.schoolId) ?? [];
      let studentsRemaining = share.students;
      for (let classIndex = 0; classIndex < classSeats.length && studentsRemaining > 0; classIndex += 1) {
        const students = Math.min(classSeats[classIndex], studentsRemaining);
        if (students <= 0) continue;
        classSeats[classIndex] -= students;
        studentsRemaining -= students;
        enrollments.push({
          sourceKey: source.key,
          schoolId: share.schoolId,
          classIndex,
          teacherQualification: teachers[classIndex]?.qualification ?? 0,
          students,
          associatedBenefit: share.associatedBenefit,
        });
      }
    }
  }
  return enrollments;
}

export async function simulateSchoolEnrollment(
  client: PoolClient,
  input: {
    schoolId: string;
    schools: readonly SchoolSystemBuilding[];
    residences: readonly SchoolSystemResidence[];
    demandByProduct: ReadonlyMap<string, number>;
    averagePrices: ReadonlyMap<string, number>;
    shops: readonly Pick<SalesShop, 'cityId' | 'productId' | 'price'>[];
    history: readonly CityProductSale[];
  },
): Promise<SchoolEnrollmentSimulation> {
  const schools = input.schools.filter((school) => school.cycleActive);
  const targetSchool = schools.find((school) => school.id === input.schoolId);
  if (!targetSchool) {
    throw new Error('A escola selecionada não está disponível para a simulação.');
  }
  const cityIds = [...new Set(schools.map((school) => school.cityId))];
  const workforceBySchool = await getSchoolWorkforce(client, schools);
  const sources = await loadStudentSources(client, cityIds);
  const basketCostsByCity = new Map(
    cityIds.map((cityId) => [
      cityId,
      getSchoolBasketCosts(
        cityId,
        input.demandByProduct,
        input.averagePrices,
        input.shops,
        input.history,
      ),
    ]),
  );
  const enrollments = allocateSchoolEnrollments(
    sources,
    schools,
    workforceBySchool,
    new Map(input.residences.map((residence) => [residence.id, residence])),
    basketCostsByCity,
  );
  const teacherCount = workforceBySchool.get(targetSchool.id)?.teacherCount ?? 0;
  return {
    students: enrollments
      .filter((enrollment) => enrollment.schoolId === targetSchool.id)
      .reduce((total, enrollment) => total + enrollment.students, 0),
    teacherCount,
    capacity: teacherCount * targetSchool.classSize,
  };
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
    const bins: {
      schoolId: string | null;
      classIndex: number;
      teacherQualification: number;
      students: number;
    }[] =
      [...(enrollmentsBySource.get(source.key) ?? [])]
      .sort(
        (first, second) =>
          second.associatedBenefit - first.associatedBenefit ||
          first.schoolId.localeCompare(second.schoolId) ||
          first.classIndex - second.classIndex,
      )
      .map((enrollment) => ({
        schoolId: enrollment.schoolId,
        classIndex: enrollment.classIndex,
        teacherQualification: enrollment.teacherQualification,
        students: enrollment.students,
      }));
    const enrolledCount = bins.reduce((total, bin) => total + bin.students, 0);
    if (source.students > enrolledCount) {
      bins.push({
        schoolId: null,
        classIndex: 0,
        teacherQualification: 0,
        students: source.students - enrolledCount,
      });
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
          classIndex: bin.classIndex,
          teacherQualification: bin.teacherQualification,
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
        average_qualification, class_index, teacher_qualification,
        progress_months, last_studied_month)
     SELECT batch.id, batch.source_key, batch.residence_id, batch.school_id,
            batch.education_level, batch.students, batch.average_qualification,
            batch.class_index, batch.teacher_qualification,
            batch.progress_months, batch.last_studied_month
     FROM UNNEST(
       $1::uuid[], $2::text[], $3::uuid[], $4::uuid[], $5::smallint[],
       $6::integer[], $7::double precision[], $8::smallint[],
       $9::double precision[], $10::integer[], $11::date[]
     ) AS batch(
       id, source_key, residence_id, school_id, education_level, students,
       average_qualification, class_index, teacher_qualification,
       progress_months, last_studied_month
     )`,
    [
      cohorts.map((cohort) => cohort.id),
      cohorts.map((cohort) => cohort.sourceKey),
      cohorts.map((cohort) => cohort.residenceId),
      cohorts.map((cohort) => cohort.schoolId),
      cohorts.map((cohort) => cohort.educationLevel),
      cohorts.map((cohort) => cohort.students),
      cohorts.map((cohort) => cohort.averageQualification),
      cohorts.map((cohort) => cohort.classIndex),
      cohorts.map((cohort) => cohort.teacherQualification),
      cohorts.map((cohort) => cohort.progressMonths),
      cohorts.map((cohort) => cohort.lastStudiedMonth),
    ],
  );
}

async function persistSchoolTeachers(
  client: PoolClient,
  schools: readonly SchoolSystemBuilding[],
  workforceBySchool: ReadonlyMap<string, SchoolWorkforce>,
): Promise<void> {
  const schoolIds = schools.map((school) => school.id);
  if (schoolIds.length === 0) return;
  const entries = schools.flatMap((school) =>
    (workforceBySchool.get(school.id)?.teachers ?? []).map((teacher, classIndex) => ({
      schoolId: school.id,
      classIndex,
      qualification: teacher.qualification,
      extraordinaryResidentId: teacher.extraordinaryResidentId,
    })),
  );
  await client.query('DELETE FROM school_cycle_teachers WHERE school_id = ANY($1::uuid[])', [
    schoolIds,
  ]);
  if (entries.length === 0) return;
  await client.query(
    `INSERT INTO school_cycle_teachers
       (school_id, class_index, qualification, extraordinary_resident_id)
     SELECT batch.school_id, batch.class_index, batch.qualification,
            batch.extraordinary_resident_id
     FROM UNNEST(
       $1::uuid[], $2::smallint[], $3::double precision[], $4::uuid[]
     ) AS batch(school_id, class_index, qualification, extraordinary_resident_id)`,
    [
      entries.map((entry) => entry.schoolId),
      entries.map((entry) => entry.classIndex),
      entries.map((entry) => entry.qualification),
      entries.map((entry) => entry.extraordinaryResidentId),
    ],
  );
}

async function loadSchoolClassProgress(
  client: PoolClient,
  schoolIds: readonly string[],
): Promise<Map<string, SchoolClassProgress>> {
  if (schoolIds.length === 0) return new Map();
  const { rows } = await client.query<{
    school_id: string;
    class_index: number;
    cycle_started_at: string;
    progress_months: number;
    elapsed_days: number;
    student_days: number;
    accumulated_person_qa: number;
    last_processed_day: string;
  }>(
    `SELECT school_id, class_index,
            to_char(cycle_started_at, 'YYYY-MM-DD') AS cycle_started_at,
            progress_months, elapsed_days, student_days::float8 AS student_days,
            accumulated_person_qa::float8 AS accumulated_person_qa,
            to_char(last_processed_day, 'YYYY-MM-DD') AS last_processed_day
     FROM school_cycle_class_progress
     WHERE school_id = ANY($1::uuid[])`,
    [schoolIds],
  );
  return new Map(rows.map((row) => {
    const progress: SchoolClassProgress = {
      schoolId: row.school_id,
      classIndex: row.class_index,
      cycleStartedAt: row.cycle_started_at,
      progressMonths: row.progress_months,
      elapsedDays: row.elapsed_days,
      studentDays: row.student_days,
      accumulatedPersonQa: row.accumulated_person_qa,
      lastProcessedDay: row.last_processed_day,
    };
    return [`${progress.schoolId}:${progress.classIndex}`, progress];
  }));
}

async function updateSchoolClassProgress(
  client: PoolClient,
  day: string,
  schools: readonly SchoolSystemBuilding[],
  workforceBySchool: ReadonlyMap<string, SchoolWorkforce>,
  cohorts: readonly StudentCohort[],
  classProgressByKey: ReadonlyMap<string, SchoolClassProgress>,
  completedClassKeys: ReadonlySet<string>,
  subsidizedChildrenBooksCityIds: ReadonlySet<string>,
): Promise<void> {
  const classTotals = new Map<string, { students: number; qualificationTotal: number }>();
  for (const cohort of cohorts) {
    if (!cohort.schoolId) continue;
    const key = `${cohort.schoolId}:${cohort.classIndex}`;
    const totals = classTotals.get(key) ?? { students: 0, qualificationTotal: 0 };
    totals.students += cohort.students;
    totals.qualificationTotal += cohort.students * cohort.averageQualification;
    classTotals.set(key, totals);
  }

  const entries = schools.flatMap((school) =>
    Array.from({ length: school.classCount }, (_, classIndex) => {
      const key = `${school.id}:${classIndex}`;
      const existing = completedClassKeys.has(key)
        ? undefined
        : classProgressByKey.get(key);
      if (existing && existing.lastProcessedDay >= day) return null;
      const totals = classTotals.get(key) ?? { students: 0, qualificationTotal: 0 };
      const teacher = workforceBySchool.get(school.id)?.teachers[classIndex];
      if (!existing && (!teacher || totals.students === 0)) return null;

      const cycleStartedAt = existing?.cycleStartedAt ?? day;
      const progressMonths = existing
        ? getCompletedSchoolMonths(cycleStartedAt, day)
        : 0;
      const expectedCycleGain = teacher && totals.students > 0
        ? getPredictedSchoolGain(
            school.type,
            teacher.qualification,
            totals.qualificationTotal / totals.students,
            school.classSize,
            school.type === 'school_i' && subsidizedChildrenBooksCityIds.has(school.cityId)
              ? MUNICIPAL_SUBSIDIZED_BOOKS_QA_PER_CYCLE
              : 0,
          )
        : 0;
      return {
        schoolId: school.id,
        classIndex,
        cycleStartedAt,
        progressMonths,
        studentDays: totals.students,
        accumulatedPersonQa: (expectedCycleGain /
          (SCHOOL_RULES[school.type].cycleYears * 365)) * totals.students,
      };
    }).filter((entry): entry is NonNullable<typeof entry> => entry !== null),
  );
  if (entries.length === 0) return;

  await client.query(
    `INSERT INTO school_cycle_class_progress
       (school_id, class_index, cycle_started_at, progress_months, elapsed_days,
        student_days, accumulated_person_qa, last_processed_day)
     SELECT batch.school_id, batch.class_index, batch.cycle_started_at,
            batch.progress_months, 1, batch.student_days,
            batch.accumulated_person_qa, $3::date
     FROM UNNEST(
       $1::uuid[], $2::smallint[], $4::date[], $5::integer[],
       $6::double precision[], $7::double precision[]
     ) AS batch(
       school_id, class_index, cycle_started_at, progress_months,
       student_days, accumulated_person_qa
     )
     ON CONFLICT (school_id, class_index)
     DO UPDATE SET
       progress_months = EXCLUDED.progress_months,
       elapsed_days = school_cycle_class_progress.elapsed_days + 1,
       student_days = school_cycle_class_progress.student_days + EXCLUDED.student_days,
       accumulated_person_qa =
         school_cycle_class_progress.accumulated_person_qa + EXCLUDED.accumulated_person_qa,
       last_processed_day = EXCLUDED.last_processed_day
     WHERE school_cycle_class_progress.last_processed_day < EXCLUDED.last_processed_day`,
    [
      entries.map((entry) => entry.schoolId),
      entries.map((entry) => entry.classIndex),
      day,
      entries.map((entry) => entry.cycleStartedAt),
      entries.map((entry) => entry.progressMonths),
      entries.map((entry) => entry.studentDays),
      entries.map((entry) => entry.accumulatedPersonQa),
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
    subsidizedChildrenBooksCityIds?: ReadonlySet<string>;
  },
): Promise<SchoolSystemResult> {
  const { day, residences, demandByProduct, averagePrices, shops, history } = input;
  const inactiveSchoolIds = input.schools
    .filter((school) => !school.cycleActive)
    .map((school) => school.id);
  let resetProgress = false;
  if (inactiveSchoolIds.length > 0) {
    const progressReset = await client.query(
      'DELETE FROM school_student_progress WHERE school_id = ANY($1::uuid[])',
      [inactiveSchoolIds],
    );
    const teacherReset = await client.query(
      'DELETE FROM school_cycle_teachers WHERE school_id = ANY($1::uuid[])',
      [inactiveSchoolIds],
    );
    const classProgressReset = await client.query(
      'DELETE FROM school_cycle_class_progress WHERE school_id = ANY($1::uuid[])',
      [inactiveSchoolIds],
    );
    resetProgress =
      (progressReset.rowCount ?? 0) > 0 ||
      (teacherReset.rowCount ?? 0) > 0 ||
      (classProgressReset.rowCount ?? 0) > 0;
  }
  const schools = input.schools.filter((school) => school.cycleActive);
  const cityIds = [...new Set(schools.map((school) => school.cityId))];
  if (cityIds.length === 0) {
    return {
      revenueByOwner: new Map(),
      studentCountBySchool: new Map(),
      changed: resetProgress,
    };
  }
  const residenceById = new Map(residences.map((residence) => [residence.id, residence]));
  const residenceIds = residences
    .filter((residence) => cityIds.includes(residence.cityId))
    .map((residence) => residence.id);
  const schoolById = new Map(schools.map((school) => [school.id, school]));
  const workforceBySchool = await getSchoolWorkforce(client, schools);
  await persistSchoolTeachers(client, schools, workforceBySchool);
  const sources = await loadStudentSources(client, cityIds);
  let cohorts = synchronizeStudentCohorts(
    sources,
    await loadCohorts(client, residenceIds),
  );
  const classProgressByKey = await loadSchoolClassProgress(
    client,
    schools.map((school) => school.id),
  );
  const completedClassKeys = new Set(
    [...classProgressByKey.entries()]
      .filter(([key, progress]) => {
        const schoolId = key.slice(0, key.lastIndexOf(':'));
        const school = schoolById.get(schoolId);
        return school !== undefined &&
          getCompletedSchoolMonths(progress.cycleStartedAt, day) >=
            SCHOOL_RULES[school.type].cycleYears * 12;
      })
      .map(([key]) => key),
  );
  cohorts = await graduateStudents(
    client,
    cohorts,
    schools,
    classProgressByKey,
    completedClassKeys,
  );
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
  await updateSchoolClassProgress(
    client,
    day,
    schools,
    workforceBySchool,
    balancedCohorts,
    classProgressByKey,
    completedClassKeys,
    input.subsidizedChildrenBooksCityIds ?? new Set(),
  );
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
      schools.map((school) => school.id),
      schools.map((school) => studentCountBySchool.get(school.id) ?? 0),
      schools.map((school) =>
        Math.round((studentCountBySchool.get(school.id) ?? 0) * school.price * 100) / 100,
      ),
      schools.map((school) => workforceBySchool.get(school.id)?.teacherCount ?? 0),
    ],
  );
  return { revenueByOwner, studentCountBySchool, changed: true };
}
