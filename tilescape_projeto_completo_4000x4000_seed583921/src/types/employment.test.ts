import assert from 'node:assert/strict';
import test from 'node:test';
import {
  allocateWorkers,
  allocateWorkersWithIndividualCandidates,
  allocateWorkersWithTemporaryCandidates,
  getAverageIncomes,
  getFixedResidentWorkplaceIds,
  getMaxDesiredWorkers,
  getInitialDesiredWorkers,
  getConstructionPayrollInstallment,
  getEmploymentSummary,
  getSecondStageEmploymentWellbeingPenalty,
  getTemporaryWorkerAverages,
  getTemporaryWorkerPoolSize,
  isEligibleForTemporaryWorkers,
  getImmediateConstructionHireCount,
  getWeightedAverageOfferedWage,
  getSameOwnerWorkBenefitTier,
  getTechniqueAdjustedWage,
  getWorkersForWorkPoints,
  type EmploymentResidence,
  type EmploymentWorkplace,
} from './employment.js';
import { getWorkerTechnique } from './wellbeing.js';

test('calculates the workforce needed for a daily Work Points target', () => {
  assert.equal(getWorkersForWorkPoints(1000, 8, 15, 30), 7);
  assert.equal(getWorkersForWorkPoints(1000, 8, 15, 5), 5);
  assert.equal(getWorkersForWorkPoints(0, 8, 15, 30), 0);
});

test('defaults construction offers and completed shops to their expected workforce', () => {
  assert.equal(getInitialDesiredWorkers('shop_milk', 'under_construction'), 10);
  assert.equal(getInitialDesiredWorkers('chacara', 'under_construction'), 10);
  assert.equal(
    getInitialDesiredWorkers('shop_milk', 'completed'),
    getMaxDesiredWorkers('shop_milk', 'completed'),
  );
});

test('starts a completed warehouse with four desired workers', () => {
  assert.equal(getInitialDesiredWorkers('warehouse', 'completed'), 4);
});

test('supports explicit initial construction vacancies within the building limit', () => {
  assert.equal(getInitialDesiredWorkers('chacara', 'under_construction', 40), 40);
  assert.equal(getInitialDesiredWorkers('shop_milk', 'under_construction', 40), 40);
  assert.throws(
    () => getInitialDesiredWorkers('chacara', 'under_construction', -1),
    RangeError,
  );
  assert.throws(
    () => getInitialDesiredWorkers('chacara', 'under_construction', 101),
    RangeError,
  );
});

test('splits construction payroll into four installments without losing rounding remainder', () => {
  assert.deepEqual(
    [0, 1, 2, 3].map((period) => getConstructionPayrollInstallment(10, period)),
    [2.5, 2.5, 2.5, 2.5],
  );
  assert.deepEqual(
    [0, 1, 2, 3].map((period) => getConstructionPayrollInstallment(0.01, period)),
    [0, 0, 0, 0.01],
  );
  assert.throws(() => getConstructionPayrollInstallment(10, 4), RangeError);
});

test('caps immediate construction hiring to the wage share and daily hires already made', () => {
  assert.equal(getImmediateConstructionHireCount(100, 0, 30, 100, 100), 30);
  assert.equal(getImmediateConstructionHireCount(100, 30, 30, 100, 100), 0);
  assert.equal(getImmediateConstructionHireCount(100, 30, 50, 100, 100), 20);
  assert.equal(getImmediateConstructionHireCount(100, 30, 50, 100, 5), 5);
  assert.equal(getImmediateConstructionHireCount(10, 0, 200, 100, 10), 10);
});

test('sizes temporary worker pools by the number of eligible new players', () => {
  assert.equal(getTemporaryWorkerPoolSize(0), 100);
  assert.equal(getTemporaryWorkerPoolSize(3), 130);
  assert.throws(() => getTemporaryWorkerPoolSize(-1), RangeError);
  assert.throws(() => getTemporaryWorkerPoolSize(1.5), RangeError);
});

test('requires total account patrimony to be strictly below the new-player limit', () => {
  assert.equal(isEligibleForTemporaryWorkers(499_999.99), true);
  assert.equal(isEligibleForTemporaryWorkers(500_000), false);
  assert.throws(() => isEligibleForTemporaryWorkers(Number.NaN), RangeError);
});

test('calculates city temporary worker technique and QA as person-weighted averages', () => {
  assert.deepEqual(
    getTemporaryWorkerAverages([
      { count: 9, technique: 20, qualification: 4 },
      { count: 1, technique: 80, qualification: 10 },
    ]),
    { technique: 26, qualification: 4.6 },
  );
  assert.deepEqual(getTemporaryWorkerAverages([]), { technique: 10, qualification: 0 });
});

test('counts only job offers whose technique requirement meets the city average', () => {
  const summary = getEmploymentSummary([
    {
      type: 'warehouse',
      status: 'completed',
      wage: 10,
      desiredWorkers: 5,
      employed: 2,
      minimumWorkerTechnique: 24,
    },
    {
      type: 'warehouse',
      status: 'completed',
      wage: 20,
      desiredWorkers: 4,
      employed: 1,
      minimumWorkerTechnique: 25,
    },
    {
      type: 'warehouse',
      status: 'completed',
      wage: 100,
      desiredWorkers: 10,
      employed: 3,
      minimumWorkerTechnique: 26,
    },
  ], 25);

  assert.deepEqual(summary, {
    employed: 6,
    jobOffers: 6,
    averageWage: 340 / 6,
  });
});

test('allocates temporary workers throughout their city without assigning a residence', () => {
  const workplace: EmploymentWorkplace = {
    id: 'shop',
    ownerId: 'new-player',
    cityId: 'city-a',
    type: 'furniture_factory',
    x: 1000,
    y: 1000,
    wage: 10,
    workHoursPerDay: 8,
    desiredWorkers: 4,
  };
  const temporaryPool: EmploymentResidence = {
    id: 'temporary:city-a',
    cityId: 'city-a',
    temporaryCityId: 'city-a',
    type: 'house_poor1',
    x: 0,
    y: 0,
    occupants: 8,
    availableWorkers: 8,
    wellbeing: 0,
    internalAppeal: 0,
    technique: 55,
    qualification: 6.5,
    temporaryEligiblePlayerIds: new Set(['new-player']),
  };

  const result = allocateWorkersWithTemporaryCandidates(
    [],
    [workplace],
    [],
    [temporaryPool],
  );

  assert.deepEqual(result.temporaryAssignments, [{
    workplaceId: 'shop',
    residenceId: null,
    temporaryCityId: 'city-a',
    temporaryWorkerTechnique: 55,
    temporaryWorkerQualification: 6.5,
    count: 4,
  }]);
  assert.deepEqual(result.aggregateAssignments, []);
  const ineligibleWorkplace = { ...workplace, ownerId: 'established-player' };
  assert.deepEqual(
    allocateWorkersWithTemporaryCandidates(
      [],
      [ineligibleWorkplace],
      [],
      [temporaryPool],
    ).temporaryAssignments,
    [],
  );
});

test('temporary workers do not create household employment income', () => {
  assert.deepEqual(
    [...getAverageIncomes(
      [{ id: 'house' }],
      new Map([['shop', 20]]),
      [{
        workplaceId: 'shop',
        residenceId: null,
        temporaryCityId: 'city-a',
        temporaryWorkerTechnique: 10,
        temporaryWorkerQualification: 0,
        count: 3,
      }],
    )],
    [['house', 0]],
  );
});

test('weights regional wage offers by vacancies, proximity, and city', () => {
  const workplace = {
    cityId: 'city-a',
    type: 'furniture_factory' as const,
    x: 100,
    y: 100,
  };
  assert.equal(
    getWeightedAverageOfferedWage(workplace, [
      { ...workplace, wage: 30, vacancies: 1 },
      { ...workplace, wage: 90, vacancies: 3 },
      { ...workplace, cityId: 'city-b', wage: 100, vacancies: 100 },
      { ...workplace, x: 500, wage: 100, vacancies: 100 },
    ]),
    75,
  );
});

test('identifies residences whose active residents work at home', () => {
  assert.deepEqual(
    [...getFixedResidentWorkplaceIds([
      { id: 'chacara', type: 'chacara' },
      { id: 'house', type: 'house_poor1' },
    ])],
    ['chacara'],
  );
});

test('accepts the updated maximum worker technique', () => {
  assert.equal(getWorkersForWorkPoints(900, 8, 90, 1), 1);
  assert.equal(getTechniqueAdjustedWage(1, 90, 0), 90);
  assert.throws(() => getTechniqueAdjustedWage(1, 91, 0), RangeError);
});

test('converts city wellbeing into a minimum-technique wage fallback', () => {
  const technique = getWorkerTechnique(0);
  assert.equal(technique, 10);
  assert.equal(getTechniqueAdjustedWage(1.5, technique, 1), 15);
  assert.equal(getTechniqueAdjustedWage(0.5, technique, 8), 8);
});

test('limits hiring to active residents while preserving the previous default', () => {
  const residence: EmploymentResidence = {
    id: 'home',
    cityId: 'city',
    type: 'house_poor1',
    x: 0,
    y: 0,
    occupants: 10,
    availableWorkers: 3,
    wellbeing: 100,
    internalAppeal: 10,
    technique: 10,
  };
  const workplace: EmploymentWorkplace = {
    id: 'shop',
    cityId: 'city',
    type: 'furniture_factory',
    x: 1,
    y: 0,
    wage: 10,
    workHoursPerDay: 8,
    desiredWorkers: 10,
  };

  assert.deepEqual(allocateWorkers([residence], [workplace]), [
    { workplaceId: 'shop', residenceId: 'home', count: 3 },
  ]);
  const legacyResidence: EmploymentResidence = {
    ...residence,
    availableWorkers: undefined,
  };
  assert.equal(
    allocateWorkers([legacyResidence], [workplace]).reduce(
      (total, assignment) => total + assignment.count,
      0,
    ),
    10,
  );
});

test('allows the second employment stage beyond 60 tiles while keeping distance benefits', () => {
  const residence: EmploymentResidence = {
    id: 'home',
    cityId: 'city',
    type: 'house_poor1',
    x: 0,
    y: 0,
    occupants: 1,
    availableWorkers: 1,
    wellbeing: 100,
    internalAppeal: 10,
    technique: 10,
  };
  const workplace = (id: string, x: number): EmploymentWorkplace => ({
    id,
    cityId: 'city',
    type: 'furniture_factory',
    x,
    y: 0,
    wage: 10,
    workHoursPerDay: 8,
    desiredWorkers: 1,
  });
  const farWorkplaces = [workplace('farther', 90), workplace('closer', 70)];

  assert.deepEqual(allocateWorkers([residence], farWorkplaces), []);
  assert.deepEqual(
    allocateWorkers([residence], farWorkplaces, { respectWorkerSearchRadius: false }),
    [{ workplaceId: 'closer', residenceId: 'home', count: 1 }],
  );
  assert.deepEqual(
    allocateWorkers(
      [residence],
      [{ ...farWorkplaces[0]!, cityId: 'another-city' }],
      { respectWorkerSearchRadius: false },
    ),
    [],
  );
  assert.deepEqual(
    allocateWorkers(
      [residence],
      [{ ...farWorkplaces[0]!, minimumWorkerTechnique: 11 }],
      { respectWorkerSearchRadius: false },
    ),
    [],
  );
  assert.deepEqual(
    allocateWorkersWithIndividualCandidates(
      [residence],
      [{ ...farWorkplaces[0]!, minimumWorkerQualification: 101 }],
      [{
        ...residence,
        id: 'home:extraordinary',
        assignmentResidenceId: residence.id,
        workerId: 'extraordinary',
        occupants: 1,
        availableWorkers: 1,
        qualification: 100,
      }],
      { respectWorkerSearchRadius: false },
    ).individualAssignments,
    [],
  );
});

test('calculates the second-stage wellbeing penalty from the share employed in that stage', () => {
  assert.equal(getSecondStageEmploymentWellbeingPenalty(0, 4), 0);
  assert.equal(getSecondStageEmploymentWellbeingPenalty(2, 4), 8);
  assert.equal(getSecondStageEmploymentWellbeingPenalty(4, 4), 16);
  assert.equal(getSecondStageEmploymentWellbeingPenalty(0, 0), 0);
  assert.throws(() => getSecondStageEmploymentWellbeingPenalty(2, 1), RangeError);
});

test('multiplies the work benefit by five for the same owner', () => {
  const residence: EmploymentResidence = {
    id: 'home',
    ownerId: 'player',
    cityId: 'city',
    type: 'house_poor1',
    x: 0,
    y: 0,
    occupants: 6,
    availableWorkers: 6,
    wellbeing: 100,
    internalAppeal: 10,
    technique: 10,
  };
  const otherWorkplace: EmploymentWorkplace = {
    id: 'a-other-owner',
    ownerId: 'other-player',
    cityId: 'city',
    type: 'furniture_factory',
    x: 1,
    y: 0,
    wage: 10,
    workHoursPerDay: 8,
    desiredWorkers: 10,
  };
  const sameOwnerWorkplace: EmploymentWorkplace = {
    ...otherWorkplace,
    id: 'z-same-owner',
    ownerId: 'player',
  };

  const assignments = allocateWorkers(
    [residence],
    [otherWorkplace, sameOwnerWorkplace],
  );

  assert.deepEqual(
    assignments.map(({ workplaceId, count }) => ({ workplaceId, count })),
    [
      { workplaceId: 'a-other-owner', count: 1 },
      { workplaceId: 'z-same-owner', count: 5 },
    ],
  );
});

test('selects same-owner work benefit tiers at their exact patrimony boundaries', () => {
  const cases = [
    [1_000_000, 5, 'Até C$ 1.000.000'],
    [1_000_000.01, 4, 'Acima de C$ 1.000.000 até C$ 3.000.000'],
    [3_000_000, 4, 'Acima de C$ 1.000.000 até C$ 3.000.000'],
    [3_000_000.01, 3, 'Acima de C$ 3.000.000 até C$ 9.000.000'],
    [9_000_000, 3, 'Acima de C$ 3.000.000 até C$ 9.000.000'],
    [9_000_000.01, 2, 'Acima de C$ 9.000.000 até C$ 27.000.000'],
    [27_000_000, 2, 'Acima de C$ 9.000.000 até C$ 27.000.000'],
    [27_000_000.01, 1.2, 'Acima de C$ 27.000.000'],
  ] as const;

  for (const [patrimony, multiplier, patrimonyRange] of cases) {
    assert.deepEqual(getSameOwnerWorkBenefitTier(patrimony), {
      multiplier,
      patrimonyRange,
    });
  }
  assert.throws(() => getSameOwnerWorkBenefitTier(Number.NaN), RangeError);
});

test('uses the owner patrimony tier when distributing work offers', () => {
  const residence: EmploymentResidence = {
    id: 'home',
    ownerId: 'player',
    ownerPatrimony: 10_000_000,
    cityId: 'city',
    type: 'house_poor1',
    x: 0,
    y: 0,
    occupants: 6,
    availableWorkers: 6,
    wellbeing: 100,
    internalAppeal: 10,
    technique: 10,
  };
  const otherWorkplace: EmploymentWorkplace = {
    id: 'a-other-owner',
    ownerId: 'other-player',
    cityId: 'city',
    type: 'furniture_factory',
    x: 1,
    y: 0,
    wage: 10,
    workHoursPerDay: 8,
    desiredWorkers: 10,
  };
  const sameOwnerWorkplace: EmploymentWorkplace = {
    ...otherWorkplace,
    id: 'z-same-owner',
    ownerId: 'player',
  };

  assert.deepEqual(
    allocateWorkers([residence], [otherWorkplace, sameOwnerWorkplace]).map(
      ({ workplaceId, count }) => ({ workplaceId, count }),
    ),
    [
      { workplaceId: 'a-other-owner', count: 2 },
      { workplaceId: 'z-same-owner', count: 4 },
    ],
  );
});

test('respects qualification for individual teachers before allocating household workers', () => {
  const home: EmploymentResidence = {
    id: 'home',
    cityId: 'city',
    type: 'house_poor1',
    x: 0,
    y: 0,
    occupants: 2,
    availableWorkers: 2,
    wellbeing: 100,
    internalAppeal: 10,
    technique: 10,
    qualification: 250,
  };
  const lowerQualificationHome: EmploymentResidence = {
    ...home,
    id: 'home-lower-qualification',
    qualification: 249,
  };
  const school: EmploymentWorkplace = {
    id: 'school',
    cityId: 'city',
    type: 'school_i',
    x: 1,
    y: 0,
    wage: 10,
    workHoursPerDay: 8,
    desiredWorkers: 2,
    minimumWorkerQualification: 250,
  };
  const individual = (workerId: string, qualification: number): EmploymentResidence => ({
    ...home,
    id: `${home.id}:${workerId}`,
    assignmentResidenceId: home.id,
    workerId,
    occupants: 1,
    availableWorkers: 1,
    qualification,
  });

  const assignments = allocateWorkersWithIndividualCandidates(
    [home, lowerQualificationHome],
    [school],
    [
      individual('qualified', 250),
      {
        ...individual('unqualified', 249),
        assignmentResidenceId: lowerQualificationHome.id,
      },
    ],
  );

  assert.deepEqual(assignments.individualAssignments, [{
    workplaceId: 'school',
    residenceId: 'home',
    count: 1,
    workerId: 'qualified',
  }]);
  assert.deepEqual(assignments.aggregateAssignments, [{
    workplaceId: 'school',
    residenceId: 'home',
    count: 1,
  }]);
});

test('processes extraordinary residents globally by descending QA before household workers', () => {
  const lowerQaHome: EmploymentResidence = {
    id: 'lower-qa-home',
    cityId: 'city',
    type: 'house_poor1',
    x: 0,
    y: 0,
    occupants: 1,
    availableWorkers: 1,
    wellbeing: 100,
    internalAppeal: 100,
    technique: 10,
  };
  const higherQaHome: EmploymentResidence = {
    ...lowerQaHome,
    id: 'higher-qa-home',
    x: 3,
    internalAppeal: 0,
  };
  const workplace: EmploymentWorkplace = {
    id: 'workplace',
    cityId: 'city',
    type: 'furniture_factory',
    x: 2,
    y: 0,
    wage: 10,
    workHoursPerDay: 8,
    desiredWorkers: 2,
  };
  const extraordinary = (
    home: EmploymentResidence,
    workerId: string,
    qualification: number,
  ): EmploymentResidence => ({
    ...home,
    id: `${home.id}:${workerId}`,
    assignmentResidenceId: home.id,
    workerId,
    occupants: 1,
    availableWorkers: 1,
    qualification,
  });

  const assignments = allocateWorkersWithIndividualCandidates(
    [lowerQaHome, higherQaHome],
    [workplace],
    [
      extraordinary(lowerQaHome, 'lower-qa', 75),
      extraordinary(higherQaHome, 'higher-qa', 125),
    ],
  );

  assert.deepEqual(
    assignments.individualAssignments.map((assignment) => ({
      residenceId: assignment.residenceId,
      workerId: 'workerId' in assignment ? assignment.workerId : undefined,
    })),
    [
      { residenceId: 'higher-qa-home', workerId: 'higher-qa' },
      { residenceId: 'lower-qa-home', workerId: 'lower-qa' },
    ],
  );
  assert.deepEqual(assignments.aggregateAssignments, []);
});

test('multiplies extraordinary candidates benefit by five for school vacancies only', () => {
  const home: EmploymentResidence = {
    id: 'home',
    cityId: 'city',
    type: 'house_poor1',
    x: 0,
    y: 0,
    occupants: 1,
    availableWorkers: 1,
    wellbeing: 100,
    internalAppeal: 10,
    technique: 10,
  };
  const factory: EmploymentWorkplace = {
    id: 'a-factory',
    cityId: 'city',
    type: 'furniture_factory',
    x: 1,
    y: 0,
    wage: 20,
    workHoursPerDay: 8,
    desiredWorkers: 1,
  };
  const school: EmploymentWorkplace = {
    ...factory,
    id: 'z-school',
    type: 'school_i',
    wage: 10,
  };
  const extraordinary: EmploymentResidence = {
    ...home,
    id: 'home:extraordinary',
    assignmentResidenceId: home.id,
    workerId: 'extraordinary',
    qualification: 100,
  };

  const individualAssignments = allocateWorkersWithIndividualCandidates(
    [home],
    [factory, school],
    [extraordinary],
  ).individualAssignments;
  const householdAssignments = allocateWorkers([home], [factory, school]);

  assert.deepEqual(
    individualAssignments.map(({ workplaceId }) => workplaceId),
    ['z-school'],
  );
  assert.deepEqual(
    householdAssignments.map(({ workplaceId }) => workplaceId),
    ['a-factory'],
  );
});

test('does not stack the same-owner patrimony tier with the extraordinary school bonus', () => {
  const home: EmploymentResidence = {
    id: 'home',
    ownerId: 'player',
    ownerPatrimony: 50_000_000,
    cityId: 'city',
    type: 'house_poor1',
    x: 0,
    y: 0,
    occupants: 1,
    availableWorkers: 1,
    wellbeing: 100,
    internalAppeal: 10,
    technique: 10,
  };
  const otherSchool: EmploymentWorkplace = {
    id: 'a-other-owner-school',
    ownerId: 'other-player',
    cityId: 'city',
    type: 'school_i',
    x: 1,
    y: 0,
    wage: 11,
    workHoursPerDay: 8,
    desiredWorkers: 1,
  };
  const sameOwnerSchool: EmploymentWorkplace = {
    ...otherSchool,
    id: 'z-same-owner-school',
    ownerId: 'player',
    wage: 10,
  };
  const extraordinary: EmploymentResidence = {
    ...home,
    id: 'home:extraordinary',
    assignmentResidenceId: home.id,
    workerId: 'extraordinary',
    qualification: 100,
  };

  const assignments = allocateWorkersWithIndividualCandidates(
    [home],
    [otherSchool, sameOwnerSchool],
    [extraordinary],
  ).individualAssignments;

  assert.deepEqual(
    assignments.map(({ workplaceId }) => workplaceId),
    ['a-other-owner-school'],
  );
});

test('enforces a workplace qualification minimum for individual residents', () => {
  const workplace: EmploymentWorkplace = {
    id: 'school',
    cityId: 'city',
    type: 'school_i',
    x: 1,
    y: 0,
    wage: 10,
    workHoursPerDay: 8,
    desiredWorkers: 2,
    minimumWorkerQualification: 250,
  };
  const resident = (workerId: string, qualification: number): EmploymentResidence => ({
    id: `home:${workerId}`,
    assignmentResidenceId: 'home',
    workerId,
    cityId: 'city',
    type: 'house_poor1',
    x: 0,
    y: 0,
    occupants: 1,
    availableWorkers: 1,
    wellbeing: 100,
    internalAppeal: 10,
    technique: 10,
    qualification,
  });

  assert.deepEqual(
    allocateWorkers([
      resident('unqualified', 249),
      resident('qualified', 250),
    ], [workplace]),
    [{
      workplaceId: 'school',
      residenceId: 'home',
      count: 1,
      workerId: 'qualified',
    }],
  );
});
