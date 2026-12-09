import assert from 'node:assert/strict';
import test from 'node:test';
import {
  allocateSchoolEnrollmentShares,
  getEfficiencyAdjustedSchoolQualification,
  getExpectedFinalSchoolQualification,
  getPredictedSchoolGain,
  getProjectedSchoolEfficiencyRatio,
  getSchoolRoomInfluence,
  getSchoolEfficiencyIncrement,
  parseSchoolCycleAction,
  parseSchoolEnrollmentSimulationSettings,
  parseSchoolSettings,
  SCHOOL_RULES,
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

test('school efficiency scales only the qualification gain', () => {
  const expectedGain = getPredictedSchoolGain('school_i', 100, 4, 40);
  assert.equal(
    getEfficiencyAdjustedSchoolQualification('school_i', 100, 4, 40, 0.8),
    4 + expectedGain * 0.8,
  );
  assert.throws(
    () => getEfficiencyAdjustedSchoolQualification('school_i', 100, 4, 40, 1.01),
    RangeError,
  );
});

test('projected school efficiency extrapolates observed progress to the full cycle', () => {
  assert.equal(getProjectedSchoolEfficiencyRatio(0, 0, 48), null);
  assert.ok(Math.abs((getProjectedSchoolEfficiencyRatio(0.4, 24, 48) ?? 0) - 0.8) < 1e-12);
  assert.equal(getProjectedSchoolEfficiencyRatio(0.75, 24, 48), 1);
});

test('school efficiency accumulates the daily class occupancy fraction over its cycle', () => {
  const fullClassIncrement = getSchoolEfficiencyIncrement('school_i', 10, 10);
  const halfClassIncrement = getSchoolEfficiencyIncrement('school_i', 5, 10);
  assert.equal(fullClassIncrement * (4 * 365), 1);
  assert.equal(halfClassIncrement * (4 * 365), 0.5);
  assert.throws(() => getSchoolEfficiencyIncrement('school_i', 11, 0), RangeError);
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
