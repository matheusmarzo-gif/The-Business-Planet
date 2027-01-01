import { MIN_SHOP_PRICE, MAX_SHOP_PRICE } from './commerce.js';
import type { ExtraordinaryResidentProfile } from './resident-qualification.js';

export type SchoolType = 'school_i' | 'school_ii' | 'school_iii' | 'school_iv';
// Stored education level 0 represents residents with no schooling.
export type SchoolEducationLevel = 0 | 1 | 2 | 3;
export type SchoolCycleAction = 'start' | 'stop';
export const SCHOOL_TYPES: readonly SchoolType[] = [
  'school_i',
  'school_ii',
  'school_iii',
  'school_iv',
];

export interface SchoolRule {
  type: SchoolType;
  educationLevel: SchoolEducationLevel;
  cycleYears: number;
  pMax: number;
  gainTarget: number;
  teacherOffset: number;
  teacherDivisor: number;
  studentBonusThreshold?: number;
  studentBonusDivisor?: number;
  studentBonusUpperConstant?: number;
  studentBonusUpperDivisor?: number;
  cycleCoefficient: number;
}

export const SCHOOL_RULES: Readonly<Record<SchoolType, SchoolRule>> = {
  school_i: {
    type: 'school_i',
    educationLevel: 0,
    cycleYears: 4,
    pMax: 4,
    gainTarget: 1.55,
    teacherOffset: 20,
    teacherDivisor: 20,
    cycleCoefficient: 1,
  },
  school_ii: {
    type: 'school_ii',
    educationLevel: 1,
    cycleYears: 6,
    pMax: 12,
    gainTarget: 2.01,
    teacherOffset: 30,
    teacherDivisor: 25,
    studentBonusThreshold: 4,
    studentBonusDivisor: 16,
    studentBonusUpperConstant: 0.75,
    studentBonusUpperDivisor: 4,
    cycleCoefficient: 3.2 / 4,
  },
  school_iii: {
    type: 'school_iii',
    educationLevel: 2,
    cycleYears: 3,
    pMax: 20.4,
    gainTarget: 3,
    teacherOffset: 40,
    teacherDivisor: 25,
    studentBonusThreshold: 7.2,
    studentBonusDivisor: 7.2 * 6,
    studentBonusUpperConstant: 1.75,
    studentBonusUpperDivisor: 2,
    cycleCoefficient: 3.6 / 4,
  },
  school_iv: {
    type: 'school_iv',
    educationLevel: 3,
    cycleYears: 6,
    pMax: 26.24,
    gainTarget: 17.56,
    teacherOffset: 50,
    teacherDivisor: 25,
    studentBonusThreshold: 10.8,
    studentBonusDivisor: 10.8 * 8,
    studentBonusUpperConstant: 1.88,
    studentBonusUpperDivisor: 2,
    cycleCoefficient: 16.2 / 4,
  },
};

export interface SchoolSettings {
  classSize: number;
  minimumStudentQualification: number;
  minimumTeacherQualification: number;
}

export interface SchoolEnrollmentSimulationSettings {
  classSize: number;
  minimumStudentQualification: number;
  price: number;
}

export interface SchoolEnrollmentSimulation {
  students: number;
  teacherCount: number;
  capacity: number;
}

export interface SchoolSummary {
  students: number;
  teacherCount: number;
  dailyRevenue: number;
  averageProgressMonths: number;
  lastProcessedDay: string | null;
}

export interface SchoolClassSummary {
  classNumber: number;
  teacherQualification: number | null;
  extraordinaryTeacher: (ExtraordinaryResidentProfile & { cityName: string }) | null;
  students: number;
  progressMonths: number;
  cycleMonths: number;
  averageStudentQualification: number;
  qaAcquired: number;
  averageClassSize: number;
  expectedFinalQualification: number | null;
}

export interface SchoolBasketCosts {
  food1: number;
  food2: number;
  food3: number;
  food4: number;
  goods1: number;
  goods2: number;
}

export interface SchoolBenefitInput {
  type: SchoolType;
  sameOwner?: boolean;
  teacherQualification: number;
  studentQualification: number;
  classSize: number;
  averageIncome: number;
  schoolPrice: number;
  distance: number;
  basketCosts: SchoolBasketCosts;
}

export interface SchoolEnrollmentOption {
  schoolId: string;
  associatedBenefit: number;
  availableSeats: number;
}

export interface SchoolEnrollmentShare {
  schoolId: string;
  associatedBenefit: number;
  students: number;
}

const MAX_SCHOOL_QUALIFICATION = 1_000_000_000;

export function parseSchoolEnrollmentSimulationSettings(
  value: unknown,
): SchoolEnrollmentSimulationSettings | null {
  if (typeof value !== 'object' || value === null) return null;
  const settings = value as Record<string, unknown>;
  const { classSize, minimumStudentQualification, price } = settings;
  if (
    typeof classSize !== 'number' ||
    !Number.isInteger(classSize) ||
    classSize < 1 ||
    classSize > 80 ||
    typeof minimumStudentQualification !== 'number' ||
    !Number.isFinite(minimumStudentQualification) ||
    minimumStudentQualification < 0 ||
    minimumStudentQualification > MAX_SCHOOL_QUALIFICATION ||
    typeof price !== 'number' ||
    !Number.isFinite(price) ||
    price < MIN_SHOP_PRICE ||
    price > MAX_SHOP_PRICE
  ) {
    return null;
  }
  return { classSize, minimumStudentQualification, price };
}

export function isSchoolType(type: string): type is SchoolType {
  return Object.prototype.hasOwnProperty.call(SCHOOL_RULES, type);
}

export function parseSchoolSettings(value: unknown): SchoolSettings | null {
  if (typeof value !== 'object' || value === null) return null;
  const settings = value as Record<string, unknown>;
  const { classSize, minimumStudentQualification, minimumTeacherQualification } = settings;
  if (
    typeof classSize !== 'number' ||
    !Number.isInteger(classSize) ||
    classSize < 1 ||
    classSize > 80 ||
    typeof minimumStudentQualification !== 'number' ||
    !Number.isFinite(minimumStudentQualification) ||
    minimumStudentQualification < 0 ||
    minimumStudentQualification > MAX_SCHOOL_QUALIFICATION ||
    typeof minimumTeacherQualification !== 'number' ||
    !Number.isFinite(minimumTeacherQualification) ||
    minimumTeacherQualification < 0 ||
    minimumTeacherQualification > MAX_SCHOOL_QUALIFICATION
  ) {
    return null;
  }
  return {
    classSize,
    minimumStudentQualification,
    minimumTeacherQualification,
  };
}

export function parseSchoolCycleAction(value: unknown): SchoolCycleAction | null {
  if (typeof value !== 'object' || value === null) return null;
  const action = (value as Record<string, unknown>).action;
  return action === 'start' || action === 'stop' ? action : null;
}

function assertNonNegativeFinite(value: number, label: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${label} precisa ser um número finito não negativo.`);
  }
}

function getTeacherBase(rule: SchoolRule, teacherQualification: number): number {
  const bonus = teacherQualification < 500
    ? 0
    : ((teacherQualification - 500) *
      (teacherQualification < 1000 ? 0.1 : 0.12)) /
      rule.teacherDivisor;
  return Math.min(500, teacherQualification + rule.teacherOffset) / rule.teacherDivisor + bonus;
}

function getStudentBonus(rule: SchoolRule, studentQualification: number): number {
  if (
    rule.studentBonusThreshold === undefined ||
    rule.studentBonusDivisor === undefined ||
    rule.studentBonusUpperConstant === undefined ||
    rule.studentBonusUpperDivisor === undefined
  ) {
    return 1;
  }
  return studentQualification <= rule.studentBonusThreshold
    ? studentQualification / rule.studentBonusThreshold
    : studentQualification / rule.studentBonusDivisor +
      rule.studentBonusUpperConstant / rule.studentBonusUpperDivisor;
}

export function getSchoolRoomInfluence(classSize: number): number {
  if (!Number.isInteger(classSize) || classSize < 1 || classSize > 80) {
    throw new RangeError('O tamanho da turma precisa estar entre 1 e 80 alunos.');
  }
  return ((80 - classSize) / 79) ** 2 + 0.2;
}

export function getPredictedSchoolGain(
  type: SchoolType,
  teacherQualification: number,
  studentQualification: number,
  classSize: number,
  additionalCycleGain = 0,
): number {
  assertNonNegativeFinite(teacherQualification, 'A qualificação do professor');
  assertNonNegativeFinite(studentQualification, 'A qualificação do aluno');
  assertNonNegativeFinite(additionalCycleGain, 'O bônus escolar adicional');
  const rule = SCHOOL_RULES[type];
  const teacherContribution = Math.min(rule.pMax, getTeacherBase(rule, teacherQualification));
  return rule.cycleCoefficient *
    teacherContribution *
    getStudentBonus(rule, studentQualification) *
    getSchoolRoomInfluence(classSize) +
    additionalCycleGain;
}

export function getExpectedFinalSchoolQualification(
  type: SchoolType,
  teacherQualification: number,
  studentQualification: number,
  classSize: number,
  additionalCycleGain = 0,
): number {
  return studentQualification +
    getPredictedSchoolGain(
      type,
      teacherQualification,
      studentQualification,
      classSize,
      additionalCycleGain,
    );
}

export function getProjectedFinalSchoolQualification(
  type: SchoolType,
  teacherQualification: number,
  studentQualification: number,
  classSize: number,
  elapsedDays: number,
  qaAcquired: number,
  cycleStartedAt: string,
  additionalCycleGain = 0,
): number {
  if (!Number.isInteger(elapsedDays) || elapsedDays < 0) {
    throw new RangeError('Os dias decorridos precisam ser um inteiro não negativo.');
  }
  assertNonNegativeFinite(qaAcquired, 'A QA já adquirida');
  const gainCycleDays = SCHOOL_RULES[type].cycleYears * 365;
  const remainingDays = Math.max(
    0,
    getSchoolCycleDurationDays(type, cycleStartedAt) - elapsedDays,
  );
  const remainingGain = getPredictedSchoolGain(
    type,
    teacherQualification,
    studentQualification,
    classSize,
    additionalCycleGain,
  ) * (remainingDays / gainCycleDays);
  return studentQualification + qaAcquired + remainingGain;
}

function parseSchoolDate(value: string): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new RangeError('A data escolar precisa estar no formato AAAA-MM-DD.');
  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new RangeError('A data escolar informada não é válida.');
  }
  return { year, month, day };
}

function getSchoolCycleDurationDays(type: SchoolType, cycleStartedAt: string): number {
  const start = parseSchoolDate(cycleStartedAt);
  const anniversaryMonth = start.month - 1 + SCHOOL_RULES[type].cycleYears * 12;
  const anniversaryYear = start.year + Math.floor(anniversaryMonth / 12);
  const anniversaryMonthOfYear = anniversaryMonth % 12;
  const lastDayOfAnniversaryMonth =
    new Date(Date.UTC(anniversaryYear, anniversaryMonthOfYear + 1, 0)).getUTCDate();
  const anniversaryDay = Math.min(start.day, lastDayOfAnniversaryMonth);
  const startTime = Date.UTC(start.year, start.month - 1, start.day);
  const anniversaryTime = Date.UTC(
    anniversaryYear,
    anniversaryMonthOfYear,
    anniversaryDay,
  );
  return (anniversaryTime - startTime) / 86_400_000;
}

export function getCompletedSchoolMonths(startDay: string, currentDay: string): number {
  const start = parseSchoolDate(startDay);
  const current = parseSchoolDate(currentDay);
  const startTime = Date.UTC(start.year, start.month - 1, start.day);
  const currentTime = Date.UTC(current.year, current.month - 1, current.day);
  if (currentTime < startTime) {
    throw new RangeError('A data atual não pode preceder o início da turma.');
  }

  let months = (current.year - start.year) * 12 + current.month - start.month;
  const anniversaryMonth = start.month - 1 + months;
  const anniversaryYear = start.year + Math.floor(anniversaryMonth / 12);
  const anniversaryMonthOfYear = anniversaryMonth % 12;
  const lastDayOfAnniversaryMonth =
    new Date(Date.UTC(anniversaryYear, anniversaryMonthOfYear + 1, 0)).getUTCDate();
  const anniversaryDay = Math.min(start.day, lastDayOfAnniversaryMonth);
  const anniversaryTime = Date.UTC(
    anniversaryYear,
    anniversaryMonthOfYear,
    anniversaryDay,
  );
  if (currentTime < anniversaryTime) months -= 1;
  return Math.max(0, months);
}

export function summarizeSchoolClassProgress(
  elapsedDays: number,
  studentDays: number,
  accumulatedPersonQa: number,
): { averageClassSize: number; qaAcquired: number } {
  if (!Number.isInteger(elapsedDays) || elapsedDays < 0) {
    throw new RangeError('Os dias decorridos precisam ser um inteiro não negativo.');
  }
  if (!Number.isFinite(studentDays) || studentDays < 0) {
    throw new RangeError('Os dias-aluno precisam ser finitos e não negativos.');
  }
  if (!Number.isFinite(accumulatedPersonQa) || accumulatedPersonQa < 0) {
    throw new RangeError('A QA acumulada precisa ser finita e não negativa.');
  }
  if (elapsedDays === 0) {
    if (studentDays !== 0 || accumulatedPersonQa !== 0) {
      throw new RangeError('Uma turma sem dias decorridos não pode ter progresso acumulado.');
    }
    return { averageClassSize: 0, qaAcquired: 0 };
  }
  const averageClassSize = studentDays / elapsedDays;
  return {
    averageClassSize,
    qaAcquired: averageClassSize > 0
      ? accumulatedPersonQa / averageClassSize
      : 0,
  };
}

export function getSchoolAssociatedBenefit(input: SchoolBenefitInput): number {
  const {
    type,
    teacherQualification,
    studentQualification,
    classSize,
    averageIncome,
    schoolPrice,
    distance,
    basketCosts,
  } = input;
  assertNonNegativeFinite(averageIncome, 'A renda média');
  assertNonNegativeFinite(distance, 'A distância');
  if (!Number.isFinite(schoolPrice) || schoolPrice < MIN_SHOP_PRICE || schoolPrice > MAX_SHOP_PRICE) {
    throw new RangeError('A mensalidade diária da escola é inválida.');
  }
  const requiredBasketCosts = type === 'school_i'
    ? [basketCosts.food1, basketCosts.food2]
    : type === 'school_ii'
      ? [basketCosts.food1, basketCosts.food2, basketCosts.food3, basketCosts.goods1]
      : type === 'school_iii'
        ? [
            basketCosts.food1,
            basketCosts.food2,
            basketCosts.food3,
            basketCosts.goods1,
            basketCosts.goods2,
          ]
        : [
            basketCosts.food1,
            basketCosts.food2,
            basketCosts.food3,
            basketCosts.food4,
            basketCosts.goods1,
            basketCosts.goods2,
          ];
  const totalNeeds = requiredBasketCosts.reduce((total, cost) => {
    assertNonNegativeFinite(cost, 'O custo da cesta escolar');
    return total + cost;
  }, 0);
  const totalRequiredIncome = totalNeeds + schoolPrice;
  if (totalRequiredIncome <= 0 || averageIncome < totalRequiredIncome / 3) return 0;

  const predictedGain = getPredictedSchoolGain(
    type,
    teacherQualification,
    studentQualification,
    classSize,
  );
  const targetGain = SCHOOL_RULES[type].gainTarget;
  const schoolAppeal = (predictedGain / targetGain) ** 2;
  const priceRatio = schoolPrice / totalRequiredIncome;
  const discount = (0.8 ** (1 - priceRatio) ** 3 - 1) * averageIncome;
  const distanceFactor = Math.sqrt(60 / (60 + distance));
  const errorBenefit =
    distanceFactor *
    ((averageIncome - schoolPrice - discount) / totalRequiredIncome) ** 3;
  const idealBenefit =
    (averageIncome / totalRequiredIncome -
      1 / (totalRequiredIncome * 6) -
      1 / 110) ** 3;
  if (idealBenefit === 0) return 0;
  const benefit = schoolAppeal * (errorBenefit / idealBenefit) ** 4;
  if (!Number.isFinite(benefit)) return Number.MAX_SAFE_INTEGER;
  const adjustedBenefit = benefit * (input.sameOwner ? 5 : 1);
  return Number.isFinite(adjustedBenefit) ? adjustedBenefit : Number.MAX_SAFE_INTEGER;
}

export function allocateSchoolEnrollmentShares(
  studentCount: number,
  options: readonly SchoolEnrollmentOption[],
): SchoolEnrollmentShare[] {
  if (!Number.isSafeInteger(studentCount) || studentCount < 0) {
    throw new RangeError('A quantidade de alunos precisa ser um inteiro não negativo.');
  }
  const validOptions = options.filter(
    (option) =>
      Number.isFinite(option.associatedBenefit) &&
      option.associatedBenefit > 0 &&
      Number.isFinite(option.availableSeats) &&
      option.availableSeats > 0,
  );
  if (studentCount === 0 || validOptions.length === 0) return [];
  const maxBenefit = Math.max(...validOptions.map((option) => option.associatedBenefit));
  const weights = validOptions.map(
    (option) => (option.associatedBenefit / maxBenefit) * option.availableSeats,
  );
  const totalWeight = weights.reduce((total, weight) => total + weight, 0);
  if (totalWeight <= 0) return [];

  const shares = validOptions.map((option, index) => {
    const expected = studentCount *
      (weights[index] / totalWeight) *
      Math.min(option.associatedBenefit, 1);
    const students = Math.floor(expected);
    return { ...option, students, remainder: expected - students };
  });
  const targetStudents = Math.round(shares.reduce((total, share) => total + share.students + share.remainder, 0));
  let remaining = Math.min(
    studentCount - shares.reduce((total, share) => total + share.students, 0),
    targetStudents - shares.reduce((total, share) => total + share.students, 0),
  );
  shares.sort(
    (first, second) =>
      second.remainder - first.remainder ||
      first.schoolId.localeCompare(second.schoolId),
  );
  for (const share of shares) {
    if (remaining <= 0) break;
    share.students += 1;
    remaining -= 1;
  }
  return shares
    .filter((share) => share.students > 0)
    .map(({ schoolId, associatedBenefit, students }) => ({
      schoolId,
      associatedBenefit,
      students,
    }))
    .sort(
      (first, second) =>
        second.associatedBenefit - first.associatedBenefit ||
        first.schoolId.localeCompare(second.schoolId),
    );
}
