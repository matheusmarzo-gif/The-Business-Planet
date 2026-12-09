import assert from 'node:assert/strict';
import test from 'node:test';
import type { PoolClient } from 'pg';
import { CONSUMPTION_PRODUCT_IDS } from '../src/types/commerceDemand.js';
import { getEfficiencyAdjustedSchoolQualification } from '../src/types/schools.js';
import { runSchoolSystem, simulateSchoolEnrollment } from './school-system.js';

test('school processing binds the school id when writing daily history', async () => {
  const schoolId = '00000000-0000-0000-0000-000000000001';
  const teacherHomeId = '00000000-0000-0000-0000-000000000006';
  const extraordinaryTeacherId = '00000000-0000-0000-0000-000000000007';
  const queries: { sql: string; values: unknown[] | undefined }[] = [];
  const demandByProduct = new Map(
    CONSUMPTION_PRODUCT_IDS.map((productId) => [productId, 1] as const),
  );
  const averagePrices = new Map(
    CONSUMPTION_PRODUCT_IDS.map((productId) => [productId, 10] as const),
  );
  const client = {
    query: async (sql: string, values?: unknown[]) => {
      queries.push({ sql, values });
      if (sql.includes('FROM job_assignments')) {
        return {
          rows: [{ workplace_id: schoolId, residence_id: teacherHomeId, count: 1 }],
        };
      }
      if (sql.includes('person.workplace_id = ANY')) {
        return {
          rows: [{
            id: extraordinaryTeacherId,
            workplace_id: schoolId,
            residence_id: teacherHomeId,
            qualification: 84,
          }],
        };
      }
      return { rows: [] };
    },
  } as unknown as PoolClient;

  await runSchoolSystem(client, {
    day: '2026-12-01',
    schools: [{
      id: schoolId,
      cityId: '00000000-0000-0000-0000-000000000002',
      ownerId: 'owner',
      type: 'school_i',
      x: 0,
      y: 0,
      price: 25,
      classSize: 20,
      minimumStudentQualification: 0,
      cycleActive: true,
      classCount: 1,
    }],
    residences: [],
    demandByProduct,
    averagePrices,
    shops: [],
    history: [],
  });

  const historyQuery = queries.find(({ sql }) => sql.includes('INSERT INTO school_daily_history'));
  assert.ok(historyQuery);
  assert.equal(historyQuery.values?.length, 5);
  assert.deepEqual(historyQuery.values?.[1], [schoolId]);
  const teacherQuery = queries.find(({ sql }) => sql.includes('INSERT INTO school_cycle_teachers'));
  assert.ok(teacherQuery);
  assert.deepEqual(teacherQuery.values?.[3], [extraordinaryTeacherId]);
});

test('a class graduates after its full month count and adjusts QA by accumulated efficiency', async () => {
  const schoolId = '00000000-0000-0000-0000-000000000001';
  const cityId = '00000000-0000-0000-0000-000000000002';
  const studentResidenceId = '00000000-0000-0000-0000-000000000003';
  const teacherResidenceId = '00000000-0000-0000-0000-000000000004';
  const population = new Map([
    [0, {
      residence_id: studentResidenceId,
      city_id: cityId,
      building_type: 'house_poor1',
      tile_x: 0,
      tile_y: 0,
      education_level: 0,
      people: 100,
      average_qualification: 5,
    }],
    [1, {
      residence_id: studentResidenceId,
      city_id: cityId,
      building_type: 'house_poor1',
      tile_x: 0,
      tile_y: 0,
      education_level: 1,
      people: 100,
      average_qualification: 10,
    }],
  ]);
  const queries: { sql: string; values: unknown[] | undefined }[] = [];
  let efficiencyRatio = 1;
  const client = {
    query: async (sql: string, values?: unknown[]) => {
      queries.push({ sql, values });
      const normalizedSql = sql.replace(/\s+/g, ' ').toLowerCase();
      if (normalizedSql.includes('from job_assignments')) {
        return {
          rows: [{
            workplace_id: schoolId,
            residence_id: teacherResidenceId,
            count: 1,
          }],
        };
      }
      if (normalizedSql.includes('group by residence_id')) {
        return {
          rows: [{ residence_id: teacherResidenceId, average_qualification: 25.69 }],
        };
      }
      if (normalizedSql.includes('person.workplace_id = any')) return { rows: [] };
      if (normalizedSql.includes('from resident_population_groups population')) {
        return { rows: [...population.values()] };
      }
      if (normalizedSql.includes('join all_buildings home')) return { rows: [] };
      if (normalizedSql.startsWith('select id, source_key, residence_id, school_id')) {
        return {
          rows: [{
            id: '00000000-0000-0000-0000-000000000005',
            source_key: `group:${studentResidenceId}:0`,
            residence_id: studentResidenceId,
            school_id: schoolId,
            education_level: 0,
            students: 20,
            average_qualification: 4,
            class_index: 0,
            teacher_qualification: 25.69,
            progress_months: 47,
            last_studied_month: '2026-11-01',
          }],
        };
      }
      if (normalizedSql.includes('from school_cycle_class_efficiency')) {
        return {
          rows: [{ school_id: schoolId, class_index: 0, efficiency_ratio: efficiencyRatio }],
        };
      }
      if (normalizedSql.startsWith('delete from resident_population_groups')) {
        population.delete(Number(values?.[1]));
        return { rows: [], rowCount: 1 };
      }
      if (normalizedSql.startsWith('update resident_population_groups')) {
        const educationLevel = Number(values?.[1]);
        const group = population.get(educationLevel);
        assert.ok(group);
        population.set(educationLevel, {
          ...group,
          people: Number(values?.[2]),
          average_qualification: Number(values?.[3]),
        });
        return { rows: [], rowCount: 1 };
      }
      if (normalizedSql.startsWith('insert into resident_population_groups')) {
        const educationLevel = Number(values?.[1]);
        const people = Number(values?.[2]);
        const averageQualification = Number(values?.[3]);
        const existing = population.get(educationLevel);
        population.set(educationLevel, existing
          ? {
              ...existing,
              people: existing.people + people,
              average_qualification:
                (existing.people * existing.average_qualification +
                  people * averageQualification) /
                (existing.people + people),
            }
          : {
              residence_id: String(values?.[0]),
              city_id: cityId,
              building_type: 'house_poor1',
              tile_x: 0,
              tile_y: 0,
              education_level: educationLevel,
              people,
              average_qualification: averageQualification,
            });
        return { rows: [], rowCount: 1 };
      }
      return { rows: [] };
    },
  } as unknown as PoolClient;

  const input = {
    schools: [{
      id: schoolId,
      cityId,
      ownerId: 'owner',
      type: 'school_i' as const,
      x: 0,
      y: 0,
      price: 25,
      classSize: 20,
      minimumStudentQualification: 0,
      cycleActive: true,
      classCount: 1,
    }],
    residences: [{
      id: studentResidenceId,
      cityId,
      type: 'house_poor1' as const,
      x: 0,
      y: 0,
      averageIncome: 1_000,
    }],
    demandByProduct: new Map(CONSUMPTION_PRODUCT_IDS.map((id) => [id, 1])),
    averagePrices: new Map(CONSUMPTION_PRODUCT_IDS.map((id) => [id, 10])),
    shops: [],
    history: [],
  };
  await runSchoolSystem(client, { ...input, day: '2026-11-02' });
  assert.equal(population.get(0)?.people, 100);
  assert.equal(population.get(1)?.people, 100);

  efficiencyRatio = 0.8;
  const result = await runSchoolSystem(client, { ...input, day: '2026-12-01' });

  const graduatedQualification = getEfficiencyAdjustedSchoolQualification(
    'school_i',
    25.69,
    4,
    20,
    0.8,
  );
  assert.equal(population.get(0)?.people, 80);
  assert.equal(population.get(0)?.average_qualification, 5.25);
  assert.equal(population.get(1)?.people, 120);
  assert.ok(Math.abs(
    (population.get(1)?.average_qualification ?? 0) -
      (100 * 10 + 20 * graduatedQualification) / 120,
  ) < 1e-12);
  assert.equal(result.studentCountBySchool.get(schoolId) ?? 0, 20);
  const persistedCohorts = queries.filter(({ sql }) =>
    sql.includes('INSERT INTO school_student_progress'),
  ).pop();
  assert.ok(persistedCohorts);
  const persistedSchoolIds = persistedCohorts.values?.[3];
  const persistedEducationLevels = persistedCohorts.values?.[4];
  assert.ok(Array.isArray(persistedSchoolIds));
  assert.ok(Array.isArray(persistedEducationLevels));
  assert.ok(persistedSchoolIds.some(
    (schoolId, index) => schoolId === null && persistedEducationLevels[index] === 1,
  ));
});

test('school enrollment simulation weights participation by remaining class seats', async () => {
  const schoolA = '00000000-0000-0000-0000-000000000001';
  const schoolB = '00000000-0000-0000-0000-000000000003';
  const cityId = '00000000-0000-0000-0000-000000000002';
  const client = {
    query: async (sql: string) => {
      if (sql.includes('FROM job_assignments')) {
        return {
          rows: [
            { workplace_id: schoolA, residence_id: 'teacher-home', count: 1 },
            { workplace_id: schoolB, residence_id: 'teacher-home', count: 3 },
          ],
        };
      }
      if (sql.includes('GROUP BY residence_id')) {
        return { rows: [{ residence_id: 'teacher-home', average_qualification: 60 }] };
      }
      if (sql.includes('FROM resident_population_groups population')) {
        return {
          rows: [{
            residence_id: 'student-home',
            city_id: cityId,
            building_type: 'house_poor1',
            tile_x: 0,
            tile_y: 0,
            education_level: 0,
            people: 40,
            average_qualification: 50,
          }],
        };
      }
      return { rows: [] };
    },
  } as unknown as PoolClient;
  const schools = [schoolA, schoolB].map((id, index) => ({
    id,
    cityId,
    ownerId: 'owner',
    type: 'school_i' as const,
    x: 0,
    y: 0,
    price: 25,
    classSize: 20,
    minimumStudentQualification: 0,
    cycleActive: true,
    classCount: index === 0 ? 1 : 3,
  }));
  const simulationInput = {
    schools,
    residences: [{
      id: 'student-home',
      cityId,
      type: 'house_poor1' as const,
      x: 0,
      y: 0,
      averageIncome: 1_000,
    }],
    demandByProduct: new Map(CONSUMPTION_PRODUCT_IDS.map((id) => [id, 1])),
    averagePrices: new Map(CONSUMPTION_PRODUCT_IDS.map((id) => [id, 10])),
    shops: [],
    history: [],
  };
  const [resultA, resultB] = await Promise.all([
    simulateSchoolEnrollment(client, { ...simulationInput, schoolId: schoolA }),
    simulateSchoolEnrollment(client, { ...simulationInput, schoolId: schoolB }),
  ]);

  assert.equal(resultA.capacity, 20);
  assert.equal(resultB.capacity, 60);
  assert.ok(resultA.students > 0);
  assert.ok(resultB.students > resultA.students);
});
