import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  allocateResidentGroups,
  createInitialResidentGroups,
  getExtraordinaryDeathRate,
  segmentResidentGroup,
  transitionResidentGroups,
  type ResidentHome,
} from './resident-qualification.js';

describe('resident qualification', () => {
  it('segments an exponential group into the specified 9-by-10 sizes', () => {
    const segments = segmentResidentGroup(93_259, 5);

    assert.deepEqual(
      segments.map(({ people }) => people),
      [
        90_000,
        900, 900, 900,
        90, 90, 90, 90, 90, 90,
        9, 9,
        1,
      ],
    );
    const thousand = segmentResidentGroup(1_000, 5);
    assert.deepEqual(thousand.map(({ people }) => people), [900, 90, 9, 1]);
    assert.ok(Math.abs(thousand[0].averageQualification - 3.72) < 0.02);
    assert.ok(Math.abs(thousand[1].averageQualification - 15.22) < 0.03);
    assert.ok(Math.abs(thousand[2].averageQualification - 26.71) < 0.05);
    const weightedMean = thousand.reduce(
      (total, segment) => total + segment.people * segment.averageQualification,
      0,
    ) / 1_000;
    assert.ok(Math.abs(weightedMean - 5) < 1e-10);
    assert.deepEqual(
      segmentResidentGroup(10, 0).map(({ averageQualification }) => averageQualification),
      [0, 0],
    );
  });

  it('initializes residents with 90% active and assigns rounding carry by benefit order', () => {
    const homes: ResidentHome[] = [
      { id: 'a', occupants: 128, capacity: 128, associatedBenefit: 10 },
      { id: 'b', occupants: 120, capacity: 128, associatedBenefit: 9 },
      { id: 'c', occupants: 90, capacity: 128, associatedBenefit: 8 },
      { id: 'd', occupants: 128, capacity: 128, associatedBenefit: 7 },
      { id: 'e', occupants: 40, capacity: 128, associatedBenefit: 6 },
      { id: 'f', occupants: 100, capacity: 128, associatedBenefit: 5 },
      { id: 'g', occupants: 128, capacity: 128, associatedBenefit: 4 },
      { id: 'h', occupants: 128, capacity: 128, associatedBenefit: 3 },
      { id: 'i', occupants: 128, capacity: 128, associatedBenefit: 2 },
      { id: 'j', occupants: 10, capacity: 128, associatedBenefit: 1 },
    ];

    const groups = createInitialResidentGroups(homes);
    const activeByHome = new Map(
      groups
        .filter((group) => group.status === 'active')
        .map((group) => [group.residenceId, group.people]),
    );
    const dependentByHome = new Map(
      groups
        .filter((group) => group.status === 'dependent')
        .map((group) => [group.residenceId, group.people]),
    );
    assert.deepEqual(
      homes.map((home) => activeByHome.get(home.id)),
      [115, 108, 81, 115, 36, 90, 115, 115, 116, 9],
    );
    assert.deepEqual(
      homes.map((home) => dependentByHome.get(home.id)),
      [13, 12, 9, 13, 4, 10, 13, 13, 12, 1],
    );
  });

  it('segments and places qualifications in benefit order while preserving active/dependent shares', () => {
    const homes: ResidentHome[] = [
      [128, 'a'], [120, 'b'], [90, 'c'], [128, 'd'], [40, 'e'],
      [100, 'f'], [128, 'g'], [128, 'h'], [128, 'i'], [10, 'j'],
    ].map(([occupants, id], index) => ({
      id: String(id),
      occupants: Number(occupants),
      capacity: 128,
      associatedBenefit: 10 - index,
    }));
    const result = allocateResidentGroups(
      homes,
      [
        { status: 'active', educationLevel: 0, people: 900, averageQualification: 5 },
        { status: 'dependent', educationLevel: 0, people: 100, averageQualification: 5 },
      ],
      [],
    );
    const activeByHome = new Map(
      result.groups
        .filter((group) => group.status === 'active')
        .map((group) => [group.residenceId, group.people]),
    );
    const dependentByHome = new Map(
      result.groups
        .filter((group) => group.status === 'dependent')
        .map((group) => [group.residenceId, group.people]),
    );

    assert.deepEqual(
      homes.map((home) => activeByHome.get(home.id)),
      [115, 108, 81, 115, 36, 90, 115, 115, 116, 9],
    );
    assert.deepEqual(
      homes.map((home) => dependentByHome.get(home.id)),
      [13, 12, 9, 13, 4, 10, 13, 13, 12, 1],
    );
    assert.equal(result.groups.reduce((total, group) => total + group.people, 0), 1_000);
    assert.equal(result.newExtraordinaryGroups.length, 0);
  });

  it('merges duplicate cohorts by weighted average and extracts high-qualification segments', () => {
    const homes = [{ id: 'home', occupants: 4, capacity: 4, associatedBenefit: 1 }];
    const merged = allocateResidentGroups(
      homes,
      [
        { status: 'active', educationLevel: 4, people: 1, averageQualification: 80 },
        { status: 'active', educationLevel: 4, people: 1, averageQualification: 120 },
      ],
      [
        { id: 'person-1', status: 'active', educationLevel: 4, qualification: 125 },
        { id: 'person-2', status: 'dependent', educationLevel: 0, qualification: 5 },
      ],
    );

    assert.equal(merged.groups.length, 0);
    assert.equal(merged.newExtraordinaryGroups.length, 1);
    assert.equal(merged.newExtraordinaryGroups[0].people, 2);
    assert.equal(merged.newExtraordinaryGroups[0].averageQualification, 100);
    assert.equal(merged.individuals.length, 2);
  });

  it('preserves qualifications on promotion and resets active-to-dependent residents to QA 5', () => {
    const result = transitionResidentGroups(
      [
        { status: 'dependent', educationLevel: 0, people: 100, averageQualification: 3 },
        { status: 'active', educationLevel: 0, people: 1_000, averageQualification: 10 },
      ],
      () => 0.5,
    );
    const active = result.find((group) => group.status === 'active');
    const dependent = result.find((group) => group.status === 'dependent');

    assert.equal(active?.people, 994);
    assert.ok(active);
    assert.ok(Math.abs(active.averageQualification - (9_850 + 27) / 994) < 1e-10);
    assert.equal(dependent?.people, 106);
    assert.ok(dependent);
    assert.ok(Math.abs(dependent.averageQualification - (91 * 3 + 15 * 5) / 106) < 1e-10);
  });

  it('uses the reduced promotion rate only for dependent students', () => {
    const result = transitionResidentGroups(
      [
        { status: 'dependent', educationLevel: 0, people: 100, averageQualification: 5 },
        { status: 'dependent', educationLevel: 1, people: 100, averageQualification: 5 },
      ],
      () => 0.9,
      new Map([[0, 100]]),
      0.063,
    );
    const activeByEducation = new Map(
      result
        .filter((group) => group.status === 'active')
        .map((group) => [group.educationLevel, group.people]),
    );

    assert.equal(activeByEducation.get(0), 6);
    assert.equal(activeByEducation.get(1), 9);
  });

  it('applies the extraordinary age-based mortality bands', () => {
    assert.equal(getExtraordinaryDeathRate(60), 0);
    assert.equal(getExtraordinaryDeathRate(61), 0.02);
    assert.equal(getExtraordinaryDeathRate(71), 0.05);
    assert.equal(getExtraordinaryDeathRate(81), 0.1);
    assert.equal(getExtraordinaryDeathRate(91), 0.25);
  });
});
