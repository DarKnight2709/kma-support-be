import { ContractNumberEntity, ContractNumberType } from 'src/database/entities/contract-number.entity';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { ProjectEntity } from 'src/database/entities/project.entity';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { round2 } from 'src/shared/utils/utils';
import { EducationalSystemSummary, ProjectBatchSummary, SemesterSummary, StandardHoursRatio } from '../types';
import { MoneyLookupIndex, findMoney } from './money-lookup.helper';
import { ProjectLecturerHoursMap, calcProjectHoursForLecturer } from './project-hours.calculator';
import { calcStandardHoursForLecturer } from './standard-hours.calculator';

// ===================== CONTRACT NUMBER HELPERS =====================

interface ContractNumberInfo {
  contractForm?: any;
  contractNumber?: number;
  liquidationNumber?: number;
  firstCharacter?: string;
  lastCharacter?: string;
}

function findContractNumber(
  contractNumbers: ContractNumberEntity[],
  lecturerId: string,
  educationalSystemId: string,
  type: ContractNumberType,
  filters: { academicYearId?: string; semester?: string; projectBatch?: number },
): ContractNumberInfo {
  const found = contractNumbers.find((cn) => {
    if (cn.visitingLecturerId !== lecturerId) return false;
    if (cn.educationalSystemId !== educationalSystemId) return false;
    if (cn.type !== type) return false;
    if (filters.academicYearId && cn.academicYearId !== filters.academicYearId) return false;
    if (filters.semester && cn.semester !== (filters.semester as any)) return false;
    if (filters.projectBatch && cn.projectBatch !== filters.projectBatch) return false;
    return true;
  });

  if (!found) return {};

  return {
    contractNumber: found.contractNumber,
    liquidationNumber: found.liquidationNumber,
    firstCharacter: found.firstCharacter,
    lastCharacter: found.lastCharacter,
  };
}

// ===================== STANDARDS SUMMARIES =====================

/**
 * Build summary nhóm theo educational system từ standards
 */
export function buildStandardsGroupByEducationalSystem(
  standards: StandardEntity[],
  lecturerId: string,
  ratio: StandardHoursRatio,
  educationalSystems: EducationalSystemEntity[],
  moneyIndex: MoneyLookupIndex,
  academicCredentialId: string,
  salaryCoefficient: number,
  professionalRankId: string | null,
  contractNumbers?: ContractNumberEntity[],
  filters?: { academicYearId?: string; semester?: string },
): EducationalSystemSummary[] {
  // Nhóm standards theo educationalSystemId
  const byES = new Map<string, StandardEntity[]>();
  for (const s of standards) {
    if (!s.educationalSystemId) continue;
    if (!byES.has(s.educationalSystemId)) {
      byES.set(s.educationalSystemId, []);
    }
    byES.get(s.educationalSystemId)!.push(s);
  }

  const results: EducationalSystemSummary[] = [];

  for (const [esId, esStandards] of byES) {
    const es = educationalSystems.find((e) => e.id === esId);
    if (!es) continue;

    const totalHours = round2(
      esStandards.reduce((sum, s) => sum + calcStandardHoursForLecturer(s, lecturerId, ratio), 0),
    );

    const money = findMoney(moneyIndex, esId, academicCredentialId, salaryCoefficient, professionalRankId);
    const allOfficeApproved = esStandards.length > 0 && esStandards.every((s) => s.officeApproved === true);

    const cnInfo =
      contractNumbers && filters
        ? findContractNumber(contractNumbers, lecturerId, esId, ContractNumberType.INVITATION, filters)
        : {};

    results.push({
      educationalSystemId: esId,
      educationLevels: es.educationLevels,
      tuitions: es.tuitions,
      countLecturer: es.countLecturer,
      studentCategory: es.studentCategory,
      totalStandardHours: totalHours,
      money,
      totalMoney: round2(totalHours * money),
      allOfficeApproved,
      contractForm: contractNumbers ? es.contractForm : undefined,
      ...cnInfo,
    });
  }

  // Sort theo educationLevels, tuitions
  results.sort((a, b) => {
    const cmp = a.educationLevels.localeCompare(b.educationLevels);
    return cmp !== 0 ? cmp : a.tuitions.localeCompare(b.tuitions);
  });

  return results;
}

/**
 * Build summary nhóm theo semester từ standards
 */
export function buildStandardsGroupBySemester(
  standards: StandardEntity[],
  lecturerId: string,
  ratio: StandardHoursRatio,
  educationalSystems: EducationalSystemEntity[],
  moneyIndex: MoneyLookupIndex,
  academicCredentialId: string,
  salaryCoefficient: number,
  professionalRankId: string | null,
): SemesterSummary[] {
  // Nhóm standards theo semester
  const bySemester = new Map<string, StandardEntity[]>();
  for (const s of standards) {
    if (!s.semester) continue;
    if (!bySemester.has(s.semester)) {
      bySemester.set(s.semester, []);
    }
    bySemester.get(s.semester)!.push(s);
  }

  const results: SemesterSummary[] = [];

  for (const [semester, semesterStandards] of bySemester) {
    // Tính tổng hours và money cho semester
    let totalHours = 0;
    let totalMoney = 0;

    for (const s of semesterStandards) {
      const hours = calcStandardHoursForLecturer(s, lecturerId, ratio);
      const money = s.educationalSystemId
        ? findMoney(moneyIndex, s.educationalSystemId, academicCredentialId, salaryCoefficient, professionalRankId)
        : 0;
      totalHours += hours;
      totalMoney += hours * money;
    }

    // Build educationalSystems summary cho semester này
    const esSummary = buildStandardsGroupByEducationalSystem(
      semesterStandards,
      lecturerId,
      ratio,
      educationalSystems,
      moneyIndex,
      academicCredentialId,
      salaryCoefficient,
      professionalRankId,
    );

    results.push({
      semester,
      totalStandardHours: round2(totalHours),
      totalMoney: round2(totalMoney),
      educationalSystems: esSummary,
    });
  }

  results.sort((a, b) => a.semester.localeCompare(b.semester));
  return results;
}

// ===================== PROJECTS SUMMARIES =====================

/**
 * Build summary nhóm theo educational system từ projects
 */
export function buildProjectsGroupByEducationalSystem(
  projects: ProjectEntity[],
  lecturerId: string,
  hoursMap: ProjectLecturerHoursMap,
  educationalSystems: EducationalSystemEntity[],
  moneyIndex: MoneyLookupIndex,
  academicCredentialId: string,
  salaryCoefficient: number,
  professionalRankId: string | null,
  contractNumbers?: ContractNumberEntity[],
  filters?: { academicYearId?: string; projectBatch?: number },
): EducationalSystemSummary[] {
  // Nhóm projects theo educationalSystemId
  const byES = new Map<string, ProjectEntity[]>();
  for (const p of projects) {
    if (!p.educationalSystemId) continue;
    if (!byES.has(p.educationalSystemId)) {
      byES.set(p.educationalSystemId, []);
    }
    byES.get(p.educationalSystemId)!.push(p);
  }

  const results: EducationalSystemSummary[] = [];

  for (const [esId, esProjects] of byES) {
    const es = educationalSystems.find((e) => e.id === esId);
    if (!es) continue;

    const totalHours = round2(
      esProjects.reduce((sum, p) => sum + calcProjectHoursForLecturer(p, lecturerId, hoursMap), 0),
    );

    const money = findMoney(moneyIndex, esId, academicCredentialId, salaryCoefficient, professionalRankId);
    const allOfficeApproved = esProjects.length > 0 && esProjects.every((p) => p.officeApproved === true);

    const cnInfo =
      contractNumbers && filters
        ? findContractNumber(contractNumbers, lecturerId, esId, ContractNumberType.PROJECT, filters)
        : {};

    results.push({
      educationalSystemId: esId,
      educationLevels: es.educationLevels,
      tuitions: es.tuitions,
      countLecturer: es.countLecturer,
      studentCategory: es.studentCategory,
      totalStandardHours: totalHours,
      money,
      totalMoney: round2(totalHours * money),
      allOfficeApproved,
      contractForm: contractNumbers ? es.contractForm : undefined,
      ...cnInfo,
    });
  }

  results.sort((a, b) => {
    const cmp = a.educationLevels.localeCompare(b.educationLevels);
    return cmp !== 0 ? cmp : a.tuitions.localeCompare(b.tuitions);
  });

  return results;
}

/**
 * Build summary nhóm theo project batch từ projects
 */
export function buildProjectsGroupByProjectBatch(
  projects: ProjectEntity[],
  lecturerId: string,
  hoursMap: ProjectLecturerHoursMap,
  educationalSystems: EducationalSystemEntity[],
  moneyIndex: MoneyLookupIndex,
  academicCredentialId: string,
  salaryCoefficient: number,
  professionalRankId: string | null,
): ProjectBatchSummary[] {
  // Nhóm projects theo projectBatch
  const byBatch = new Map<number, ProjectEntity[]>();
  for (const p of projects) {
    if (!p.projectBatch) continue;
    if (!byBatch.has(p.projectBatch)) {
      byBatch.set(p.projectBatch, []);
    }
    byBatch.get(p.projectBatch)!.push(p);
  }

  const results: ProjectBatchSummary[] = [];

  for (const [batch, batchProjects] of byBatch) {
    let totalHours = 0;
    let totalMoney = 0;

    for (const p of batchProjects) {
      const hours = calcProjectHoursForLecturer(p, lecturerId, hoursMap);
      const money = p.educationalSystemId
        ? findMoney(moneyIndex, p.educationalSystemId, academicCredentialId, salaryCoefficient, professionalRankId)
        : 0;
      totalHours += hours;
      totalMoney += hours * money;
    }

    // Build educationalSystems summary cho batch này
    const esSummary = buildProjectsGroupByEducationalSystem(
      batchProjects,
      lecturerId,
      hoursMap,
      educationalSystems,
      moneyIndex,
      academicCredentialId,
      salaryCoefficient,
      professionalRankId,
    );

    results.push({
      projectBatch: batch,
      totalProjectHours: round2(totalHours),
      totalMoney: round2(totalMoney),
      educationalSystems: esSummary,
    });
  }

  results.sort((a, b) => a.projectBatch - b.projectBatch);
  return results;
}
