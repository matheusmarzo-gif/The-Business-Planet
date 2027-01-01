import assert from 'node:assert/strict';
import test from 'node:test';
import {
  allocateSchoolEnrollmentShares,
  getCompletedSchoolMonths,
  getExpectedFinalSchoolQualification,
  getProjectedFinalSchoolQualification,
  getPredictedSchoolGain,
  getSchoolAssociatedBenefit,
  getSchoolRoomInfluence,
  parseSchoolCycleAction,
  parseSchoolEnrollmentSimulationSettings,
  parseSchoolSettings,
  SCHOOL_RULES,
  summarizeSchoolClassProgress,
} from './schools.js';

test('school I accepts residents with no schooling before they graduate to level I', () => {
  assert.equal(SCHOOL_RULES.school_i.educationLevel, 0);
  assert.equal(SCHOOL_RULES.school_ii.educationLevel, 1);
  assert.equal(SCHOOL_RULES.school_iii.educationLevel, 2);
  assert.equal(SCHOOL_RULES.school_iv.educationLevel, 3);
});

test('school room influence follows the requested class-size curve', () => {
  assert.equal(getSchoolRoomInfluence(80), 0.2);
  assert.equal(getSchoolRoomInfluence(1), 1.2);
  assert.throws(() => getSchoolRoomInfluence(0), RangeError);
});

test('school cycle gains apply level caps, student bonuses, and coefficients', () => {
  assert.equal(getPredictedSchoolGain('school_i', 0, 0, 80), 0.2);
  assert.ok(Math.abs(getPredictedSchoolGain('school_ii', 500, 4, 80) - 1.92) < 1e-12);
  assert.ok(Math.abs(getPredictedSchoolGain('school_iii', 500, 7.2, 80) - 3.6) < 1e-12);
  assert.ok(Math.abs(getPredictedSchoolGain('school_iv', 500, 10.8, 80) - 16.2) < 1e-12);
});

test('subsidized books add one School I QA across the full cycle and remaining projection', () => {
  const baseGain = getPredictedSchoolGain('school_i', 500, 10, 80);
  assert.equal(getPredictedSchoolGain('school_i', 500, 10, 80, 1), baseGain + 1);
  assert.equal(getPredictedSchoolGain('school_ii', 500, 10, 80, 0),
    getPredictedSchoolGain('school_ii', 500, 10, 80));

  const projection = getProjectedFinalSchoolQualification(
    'school_i',
    500,
    10,
    80,
    0,
    0,
    '1100-01-01',
    1,
  );
  assert.equal(projection, 10 + baseGain + 1);
});

test('expected class qualification uses that class teacher and its average student QA', () => {
  const classSize = 40;
  const studentQualification = 12;
  const teacherQualification = 600;
  const roomInfluence = ((80 - classSize) / 79) ** 2 + 0.2;
  const expectedGain = Math.min(
    4,
    Math.min(500, teacherQualification + 20) / 20 +
      ((teacherQualification - 500) * 0.1) / 20,
  );
  assert.ok(Math.abs(
    getExpectedFinalSchoolQualification(
      'school_i',
      teacherQualification,
      studentQualification,
      classSize,
    ) - (studentQualification + expectedGain * roomInfluence),
  ) < 1e-12);
});

test('projects final QA using acquired progress and the remaining cycle at current conditions', () => {
  const type = 'school_i';
  const teacherQualification = 500;
  const studentQualification = 10;
  const classSize = 80;
  const cycleStartedAt = '2024-01-31';
  const elapsedDays = 2 * 365;
  const qaAcquired = 1.5;
  const fullCycleGain = getPredictedSchoolGain(
    type,
    teacherQualification,
    studentQualification,
    classSize,
  );
  const projected = getProjectedFinalSchoolQualification(
    type,
    teacherQualification,
    studentQualification,
    classSize,
    elapsedDays,
    qaAcquired,
    cycleStartedAt,
  );

  assert.ok(Math.abs(
    projected - (studentQualification + qaAcquired + fullCycleGain * (731 / (4 * 365))),
  ) < 1e-12);
  assert.equal(
    getProjectedFinalSchoolQualification(
      type,
      teacherQualification,
      studentQualification,
      classSize,
      1461,
      qaAcquired,
      cycleStartedAt,
    ),
    studentQualification + qaAcquired,
  );
});

test('school class months count from the class start date, not student enrollment averages', () => {
  assert.equal(getCompletedSchoolMonths('2026-12-09', '2027-01-08'), 0);
  assert.equal(getCompletedSchoolMonths('2026-12-09', '2027-01-09'), 1);
  assert.equal(getCompletedSchoolMonths('2024-01-31', '2024-02-28'), 0);
  assert.equal(getCompletedSchoolMonths('2024-01-31', '2024-02-29'), 1);
});

test('school class progress averages enrollment and apportions accumulated person-QA', () => {
  assert.deepEqual(summarizeSchoolClassProgress(10, 50, 4), {
    averageClassSize: 5,
    qaAcquired: 0.8,
  });
  assert.deepEqual(summarizeSchoolClassProgress(10, 0, 0), {
    averageClassSize: 0,
    qaAcquired: 0,
  });
});

test('school settings reject out-of-range class sizes and invalid qualification values', () => {
  assert.deepEqual(parseSchoolSettings({
    classSize: 40,
    minimumStudentQualification: 0,
    minimumTeacherQualification: 250,
  }), {
    classSize: 40,
    minimumStudentQualification: 0,
    minimumTeacherQualification: 250,
  });
  assert.equal(parseSchoolSettings({
    classSize: 81,
    minimumStudentQualification: 0,
    minimumTeacherQualification: 0,
  }), null);
  assert.equal(parseSchoolSettings({
    classSize: 40,
    minimumStudentQualification: Number.POSITIVE_INFINITY,
    minimumTeacherQualification: 0,
  }), null);
});

test('school enrollment simulation settings validate class size, student QA, and daily fee', () => {
  assert.deepEqual(parseSchoolEnrollmentSimulationSettings({
    classSize: 40,
    minimumStudentQualification: 0,
    price: 25,
  }), {
    classSize: 40,
    minimumStudentQualification: 0,
    price: 25,
  });
  assert.equal(parseSchoolEnrollmentSimulationSettings({
    classSize: 81,
    minimumStudentQualification: 0,
    price: 25,
  }), null);
  assert.equal(parseSchoolEnrollmentSimulationSettings({
    classSize: 40,
    minimumStudentQualification: -1,
    price: 25,
  }), null);
  assert.equal(parseSchoolEnrollmentSimulationSettings({
    classSize: 40,
    minimumStudentQualification: 0,
    price: 0,
  }), null);
});

test('school cycle action parser accepts only start and stop requests', () => {
  assert.equal(parseSchoolCycleAction({ action: 'start' }), 'start');
  assert.equal(parseSchoolCycleAction({ action: 'stop' }), 'stop');
  assert.equal(parseSchoolCycleAction({ action: 'pause' }), null);
  assert.equal(parseSchoolCycleAction(null), null);
});

test('school enrollment shares apply the associated-benefit participation factor', () => {
  assert.deepEqual(
    allocateSchoolEnrollmentShares(100, [
      { schoolId: 'preferred', associatedBenefit: 1.6, availableSeats: 1 },
      { schoolId: 'other', associatedBenefit: 0.4, availableSeats: 1 },
    ]),
    [
      { schoolId: 'preferred', associatedBenefit: 1.6, students: 80 },
      { schoolId: 'other', associatedBenefit: 0.4, students: 8 },
    ],
  );
  assert.deepEqual(allocateSchoolEnrollmentShares(10, [
    { schoolId: 'unaffordable', associatedBenefit: 0, availableSeats: 10 },
    { schoolId: 'full', associatedBenefit: 2, availableSeats: 0 },
  ]), []);
});

test('school enrollment shares weight associated benefit by remaining seats', () => {
  assert.deepEqual(
    allocateSchoolEnrollmentShares(100, [
      { schoolId: 'school-a', associatedBenefit: 1.3, availableSeats: 5 },
      { schoolId: 'school-b', associatedBenefit: 1.5, availableSeats: 10 },
      { schoolId: 'school-c', associatedBenefit: 2, availableSeats: 2 },
    ]),
    [
      { schoolId: 'school-c', associatedBenefit: 2, students: 16 },
      { schoolId: 'school-b', associatedBenefit: 1.5, students: 59 },
      { schoolId: 'school-a', associatedBenefit: 1.3, students: 25 },
    ],
  );
});

test('multiplies school enrollment benefit by five for the same owner', () => {
  const input = {
    type: 'school_i' as const,
    teacherQualification: 500,
    studentQualification: 5,
    classSize: 40,
    averageIncome: 100,
    schoolPrice: 10,
    distance: 10,
    basketCosts: {
      food1: 1,
      food2: 1,
      food3: 1,
      food4: 1,
      goods1: 1,
      goods2: 1,
    },
  };
  const regularBenefit = getSchoolAssociatedBenefit(input);
  const sameOwnerBenefit = getSchoolAssociatedBenefit({ ...input, sameOwner: true });

  assert.ok(regularBenefit > 0);
  assert.ok(Math.abs(sameOwnerBenefit - regularBenefit * 5) < 1e-8);
});
