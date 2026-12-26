import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FARM_CROP_RULES,
  getHarvestWorkPointsUntilDeadline,
  getObservedFarmWorkPointsPerUnit,
  isAutomatableFarmType,
  parseFarmAutomationSettings,
  shouldStartAutomatedCrop,
} from './farming.js';

test('estimates farm work points using the planted-quarter and observed labor efficiency', () => {
  const workPointsPerUnit = getObservedFarmWorkPointsPerUnit(
    {
      phase: 'harvesting',
      plantedDay: '2026-01-15',
      ratioSum: 144,
      days: 180,
      yieldUnits: 960,
      harvested: 0,
    },
    FARM_CROP_RULES.farm_corn,
  );
  assert.ok(
    workPointsPerUnit !== null &&
      Math.abs(workPointsPerUnit - ((1000 * 181) / (1500 * 0.8 * 0.8) + 20)) < 1e-10,
  );
  assert.equal(
    getObservedFarmWorkPointsPerUnit(
      {
        phase: 'harvesting',
        plantedDay: '2026-01-15',
        ratioSum: 0,
        days: 180,
        yieldUnits: 0,
        harvested: 0,
      },
      FARM_CROP_RULES.farm_corn,
    ),
    null,
  );
});

test('sets harvest Work Points from remaining units and the next selected calendar date', () => {
  const crop = { phase: 'harvesting' as const, yieldUnits: 500, harvested: 0 };
  const cattleRule = FARM_CROP_RULES.farm_cattle;

  assert.equal(
    getHarvestWorkPointsUntilDeadline(crop, '2026-05-01', [8, 9], cattleRule),
    218,
  );
  assert.equal(
    getHarvestWorkPointsUntilDeadline(crop, '2026-08-02', [8, 9], cattleRule),
    667,
  );
  assert.equal(
    getHarvestWorkPointsUntilDeadline(crop, '2026-10-02', [9, 8], cattleRule),
    67,
  );
  assert.equal(
    getHarvestWorkPointsUntilDeadline(crop, '2026-08-01', [8, 9], cattleRule),
    20_000,
  );
  assert.equal(
    getHarvestWorkPointsUntilDeadline(
      { ...crop, harvested: 500 },
      '2026-05-01',
      [8, 9],
      cattleRule,
    ),
    0,
  );
});

test('validates and orders farm automation settings', () => {
  assert.deepEqual(
    parseFarmAutomationSettings(
      { enabled: true, plantingMonths: [9, 3], plantingWorkers: 10, harvestWorkers: 4 },
      10,
    ),
    {
      enabled: true,
      plantingMonths: [3, 9],
      plantingWorkers: 10,
      plantingWorkersByWorkPoints: false,
      plantingWorkPointsPerDay: 0,
      harvestWorkers: 4,
      harvestWorkersByWorkPoints: false,
      harvestWorkPointsPerDay: 0,
      harvestWorkersByEndDate: false,
      harvestDeadlineMonths: [],
    },
  );
});

test('validates exclusive deadline and manual harvest Work Point settings', () => {
  const parsed = parseFarmAutomationSettings(
    {
      enabled: false,
      plantingMonths: [],
      plantingWorkers: 0,
      harvestWorkers: 4,
      harvestWorkersByWorkPoints: false,
      harvestWorkersByEndDate: true,
      harvestDeadlineMonths: [9, 8],
    },
    10,
  );

  assert.deepEqual(parsed, {
    enabled: false,
    plantingMonths: [],
    plantingWorkers: 0,
    plantingWorkersByWorkPoints: false,
    plantingWorkPointsPerDay: 0,
    harvestWorkers: 4,
    harvestWorkersByWorkPoints: false,
    harvestWorkPointsPerDay: 0,
    harvestWorkersByEndDate: true,
    harvestDeadlineMonths: [8, 9],
  });
  assert.equal(
    parseFarmAutomationSettings(
      {
        enabled: false,
        plantingMonths: [],
        plantingWorkers: 0,
        harvestWorkers: 4,
        harvestWorkersByWorkPoints: true,
        harvestWorkersByEndDate: true,
        harvestDeadlineMonths: [8],
      },
      10,
    ),
    null,
  );
  assert.equal(
    parseFarmAutomationSettings(
      {
        enabled: false,
        plantingMonths: [],
        plantingWorkers: 0,
        harvestWorkers: 4,
        harvestWorkersByEndDate: true,
        harvestDeadlineMonths: [],
      },
      10,
    ),
    null,
  );
});

test('rejects invalid farm automation settings', () => {
  assert.equal(
    parseFarmAutomationSettings(
      { enabled: true, plantingMonths: [], plantingWorkers: 2, harvestWorkers: 2 },
      10,
    ),
    null,
  );
  assert.equal(
    parseFarmAutomationSettings(
      { enabled: true, plantingMonths: [3, 3], plantingWorkers: 2, harvestWorkers: 2 },
      10,
    ),
    null,
  );
  assert.equal(
    parseFarmAutomationSettings(
      { enabled: true, plantingMonths: [13], plantingWorkers: 2, harvestWorkers: 2 },
      10,
    ),
    null,
  );
  assert.equal(
    parseFarmAutomationSettings(
      { enabled: false, plantingMonths: [], plantingWorkers: 11, harvestWorkers: 2 },
      10,
    ),
    null,
  );
});

test('starts automated crops only when idle and in a selected month', () => {
  const settings = {
    enabled: true,
    plantingMonths: [3, 9],
    plantingWorkers: 10,
    plantingWorkersByWorkPoints: false,
    plantingWorkPointsPerDay: 0,
    harvestWorkers: 4,
    harvestWorkersByWorkPoints: false,
    harvestWorkPointsPerDay: 0,
    harvestWorkersByEndDate: false,
    harvestDeadlineMonths: [],
  };
  assert.equal(shouldStartAutomatedCrop(settings, null, 3), true);
  assert.equal(shouldStartAutomatedCrop(settings, 'growing', 3), false);
  assert.equal(shouldStartAutomatedCrop(settings, null, 4), false);
  assert.equal(shouldStartAutomatedCrop(settings, null, 13), false);
  assert.equal(shouldStartAutomatedCrop({ ...settings, enabled: false }, null, 3), false);
  assert.equal(isAutomatableFarmType('farm_rice'), true);
  assert.equal(isAutomatableFarmType('farm_cattle'), true);
  assert.equal(isAutomatableFarmType('farm_sheep'), true);
  assert.equal(isAutomatableFarmType('farm_cotton'), true);
});
