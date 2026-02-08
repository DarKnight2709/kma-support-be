import { ContractNumberEntity, ContractNumberType } from 'src/database/entities/contract-number.entity';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { ProjectEntity } from 'src/database/entities/project.entity';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { round2 } from 'src/shared/utils/utils';
import {
  EducationalSystemSummary,
  LecturerMode,
  ProjectBatchSummary,
  SemesterSummary,
  StandardHoursRatio,
} from '../types';
import { calcProjectHours, calcStandardHours, ProjectLecturerHoursMap } from './calculators';
import { findMoney, MoneyLookupIndex } from './money-lookup.helper';

// ===================== COMMON OPTIONS =====================

/**
 * Options chung cho summary builder (hỗ trợ cả User và VisitingLecturer)
 */
export interface SummaryBuilderContext {
  lecturerId: string;
  mode: LecturerMode;
  academicCredentialId: string;
  salaryCoefficient: number;
  /** null cho User, có giá trị cho VisitingLecturer */
  professionalRankId?: string | null;
  /** Chỉ dùng cho VisitingLecturer */
  contractNumbers?: ContractNumberEntity[];
  /** Filters cho contract number lookup */
  filters?: { academicYearId?: string; semester?: string; projectBatch?: number };
}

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
 *
 * Hỗ trợ cả User (professionalRankId = null, không có contractNumbers)
 * và VisitingLecturer (có professionalRankId, contractNumbers)
 */
export function buildStandardsGroupByEducationalSystem(
  standards: StandardEntity[],
  ratio: StandardHoursRatio,
  educationalSystems: EducationalSystemEntity[],
  moneyIndex: MoneyLookupIndex,
  ctx: SummaryBuilderContext,
): EducationalSystemSummary[] {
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
      esStandards.reduce((sum, s) => sum + calcStandardHours(s, ctx.lecturerId, ratio, ctx.mode), 0),
    );

    const money = findMoney(
      moneyIndex,
      esId,
      ctx.academicCredentialId,
      ctx.salaryCoefficient,
      ctx.professionalRankId ?? null,
    );
    const allOfficeApproved = esStandards.length > 0 && esStandards.every((s) => s.officeApproved);

    const cnInfo =
      ctx.contractNumbers && ctx.filters
        ? findContractNumber(ctx.contractNumbers, ctx.lecturerId, esId, ContractNumberType.INVITATION, ctx.filters)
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
      contractForm: ctx.contractNumbers ? es.contractForm : undefined,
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
 * Build summary nhóm theo semester từ standards
 */
export function buildStandardsGroupBySemester(
  standards: StandardEntity[],
  ratio: StandardHoursRatio,
  educationalSystems: EducationalSystemEntity[],
  moneyIndex: MoneyLookupIndex,
  ctx: SummaryBuilderContext,
): SemesterSummary[] {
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
      const hours = calcStandardHours(s, ctx.lecturerId, ratio, ctx.mode);
      const money = s.educationalSystemId
        ? findMoney(
            moneyIndex,
            s.educationalSystemId,
            ctx.academicCredentialId,
            ctx.salaryCoefficient,
            ctx.professionalRankId ?? null,
          )
        : 0;
      totalHours += hours;
      totalMoney += hours * money;
    }

    const esSummary = buildStandardsGroupByEducationalSystem(
      semesterStandards,
      ratio,
      educationalSystems,
      moneyIndex,
      ctx,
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
  hoursMap: ProjectLecturerHoursMap,
  educationalSystems: EducationalSystemEntity[],
  moneyIndex: MoneyLookupIndex,
  ctx: SummaryBuilderContext,
): EducationalSystemSummary[] {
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
      esProjects.reduce((sum, p) => sum + calcProjectHours(p, ctx.lecturerId, hoursMap, ctx.mode), 0),
    );

    const money = findMoney(
      moneyIndex,
      esId,
      ctx.academicCredentialId,
      ctx.salaryCoefficient,
      ctx.professionalRankId ?? null,
    );
    const allOfficeApproved = esProjects.length > 0 && esProjects.every((p) => p.officeApproved === true);

    const cnInfo =
      ctx.contractNumbers && ctx.filters
        ? findContractNumber(ctx.contractNumbers, ctx.lecturerId, esId, ContractNumberType.PROJECT, ctx.filters)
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
      contractForm: ctx.contractNumbers ? es.contractForm : undefined,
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
  hoursMap: ProjectLecturerHoursMap,
  educationalSystems: EducationalSystemEntity[],
  moneyIndex: MoneyLookupIndex,
  ctx: SummaryBuilderContext,
): ProjectBatchSummary[] {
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
      const hours = calcProjectHours(p, ctx.lecturerId, hoursMap, ctx.mode);
      const money = p.educationalSystemId
        ? findMoney(
            moneyIndex,
            p.educationalSystemId,
            ctx.academicCredentialId,
            ctx.salaryCoefficient,
            ctx.professionalRankId ?? null,
          )
        : 0;
      totalHours += hours;
      totalMoney += hours * money;
    }

    const esSummary = buildProjectsGroupByEducationalSystem(
      batchProjects,
      hoursMap,
      educationalSystems,
      moneyIndex,
      ctx,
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
