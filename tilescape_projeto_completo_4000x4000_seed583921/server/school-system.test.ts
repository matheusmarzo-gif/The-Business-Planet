import assert from 'node:assert/strict';
import test from 'node:test';
import type { PoolClient } from 'pg';
import { CONSUMPTION_PRODUCT_IDS } from '../src/types/commerceDemand.js';
import { runSchoolSystem, simulateSchoolEnrollment } from './school-system.js';

test('school processing binds the school id when writing daily history', async () => {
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
      return { rows: [] };
    },
  } as unknown as PoolClient;

  await runSchoolSystem(client, {
    day: '2026-12-01',
    schools: [{
      id: '00000000-0000-0000-0000-000000000001',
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
  assert.deepEqual(historyQuery.values?.[1], ['00000000-0000-0000-0000-000000000001']);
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
