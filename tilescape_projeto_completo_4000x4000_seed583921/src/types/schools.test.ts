import assert from 'node:assert/strict';
import test from 'node:test';
import {
  allocateSchoolEnrollmentShares,
  getPredictedSchoolGain,
  getSchoolRoomInfluence,
  parseSchoolSettings,
} from './schools.js';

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

test('school enrollment shares apply the associated-benefit participation factor', () => {
  assert.deepEqual(
    allocateSchoolEnrollmentShares(100, [
      { schoolId: 'preferred', associatedBenefit: 1.6 },
      { schoolId: 'other', associatedBenefit: 0.4 },
    ]),
    [
      { schoolId: 'preferred', associatedBenefit: 1.6, students: 80 },
      { schoolId: 'other', associatedBenefit: 0.4, students: 8 },
    ],
  );
  assert.deepEqual(allocateSchoolEnrollmentShares(10, [
    { schoolId: 'unaffordable', associatedBenefit: 0 },
  ]), []);
});
