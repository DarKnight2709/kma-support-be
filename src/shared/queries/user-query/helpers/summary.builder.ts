import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { ProjectEntity } from 'src/database/entities/project.entity';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { round2 } from 'src/shared/utils/utils';
import { MoneyLookupIndex, findMoney } from '../../visiting-lecturer-query/helpers/money-lookup.helper';
import { EducationalSystemSummary, ProjectBatchSummary, SemesterSummary, StandardHoursRatio } from '../types';
import { ProjectLecturerHoursMap, calcProjectHoursForUser } from './project-hours.calculator';
import { calcStandardHoursForUser } from './standard-hours.calculator';

// ===================== STANDARDS SUMMARIES =====================

/**
 * Build summary nhóm theo educational system từ standards
 *
 * User version: không có contractNumbers, professionalRankId = null
 */
export function buildStandardsGroupByEducationalSystem(
  standards: StandardEntity[],
  userId: string,
  ratio: StandardHoursRatio,
  educationalSystems: EducationalSystemEntity[],
  moneyIndex: MoneyLookupIndex,
  academicCredentialId: string,
  salaryCoefficient: number,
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

    const totalHours = round2(esStandards.reduce((sum, s) => sum + calcStandardHoursForUser(s, userId, ratio), 0));

    // User không có professionalRankId → truyền null
    const money = findMoney(moneyIndex, esId, academicCredentialId, salaryCoefficient, null);
    const allOfficeApproved = esStandards.length > 0 && esStandards.every((s) => s.officeApproved === true);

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
  userId: string,
  ratio: StandardHoursRatio,
  educationalSystems: EducationalSystemEntity[],
  moneyIndex: MoneyLookupIndex,
  academicCredentialId: string,
  salaryCoefficient: number,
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
    let totalHours = 0;
    let totalMoney = 0;

    for (const s of semesterStandards) {
      const hours = calcStandardHoursForUser(s, userId, ratio);
      const money = s.educationalSystemId
        ? findMoney(moneyIndex, s.educationalSystemId, academicCredentialId, salaryCoefficient, null)
        : 0;
      totalHours += hours;
      totalMoney += hours * money;
    }

    // Build educationalSystems summary cho semester này
    const esSummary = buildStandardsGroupByEducationalSystem(
      semesterStandards,
      userId,
      ratio,
      educationalSystems,
      moneyIndex,
      academicCredentialId,
      salaryCoefficient,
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
 *
 * User version: không có contractNumbers, professionalRankId = null
 */
export function buildProjectsGroupByEducationalSystem(
  projects: ProjectEntity[],
  userId: string,
  hoursMap: ProjectLecturerHoursMap,
  educationalSystems: EducationalSystemEntity[],
  moneyIndex: MoneyLookupIndex,
  academicCredentialId: string,
  salaryCoefficient: number,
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

    const totalHours = round2(esProjects.reduce((sum, p) => sum + calcProjectHoursForUser(p, userId, hoursMap), 0));

    // User không có professionalRankId → truyền null
    const money = findMoney(moneyIndex, esId, academicCredentialId, salaryCoefficient, null);
    const allOfficeApproved = esProjects.length > 0 && esProjects.every((p) => p.officeApproved === true);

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
  userId: string,
  hoursMap: ProjectLecturerHoursMap,
  educationalSystems: EducationalSystemEntity[],
  moneyIndex: MoneyLookupIndex,
  academicCredentialId: string,
  salaryCoefficient: number,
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
      const hours = calcProjectHoursForUser(p, userId, hoursMap);
      const money = p.educationalSystemId
        ? findMoney(moneyIndex, p.educationalSystemId, academicCredentialId, salaryCoefficient, null)
        : 0;
      totalHours += hours;
      totalMoney += hours * money;
    }

    // Build educationalSystems summary cho batch này
    const esSummary = buildProjectsGroupByEducationalSystem(
      batchProjects,
      userId,
      hoursMap,
      educationalSystems,
      moneyIndex,
      academicCredentialId,
      salaryCoefficient,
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
