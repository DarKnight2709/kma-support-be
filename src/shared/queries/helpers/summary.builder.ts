import { ContractNumberEntity, ContractNumberType } from 'src/database/entities/contract-number.entity';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { ProjectEntity } from 'src/database/entities/project.entity';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { round2 } from 'src/shared/utils/utils';
import { TaxSettingDto } from '../../../modules/settings/dto/tax-setting';
import {
  EducationalSystemSummary,
  LecturerMode,
  ProjectBatchSummary,
  SemesterSummary,
  StandardHoursRatio,
} from '../types';
import { calcProjectHours, calcStandardHours, ProjectLecturerHoursMap } from './calculators';
import { calucateTax, findMoney, MoneyLookupIndex } from './money-lookup.helper';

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
  filters?: { academicYearId?: string; semesterId?: string | string[]; projectBatchId?: string };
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
  filters: {
    academicYearId?: string;
    semesterId?: string | string[];
    projectBatchId?: string;
  },
): ContractNumberInfo {
  const found = contractNumbers.find((cn) => {
    if (cn.visitingLecturerId !== lecturerId) return false;
    if (cn.educationalSystemId !== educationalSystemId) return false;
    if (cn.type !== type) return false;

    if (filters.academicYearId && cn.academicYearId !== filters.academicYearId) return false;

    if (filters.semesterId) {
      if (!cn.semesterId) return false;
      if (Array.isArray(filters.semesterId)) {
        if (!filters.semesterId.includes(cn.semesterId)) return false;
      } else {
        if (cn.semesterId !== filters.semesterId) return false;
      }
    }

    if (filters.projectBatchId && cn.projectBatchId !== filters.projectBatchId) return false;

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
  taxSettings: TaxSettingDto,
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

    const gross = round2(totalHours * money);
    const { net, tax } = calucateTax(gross, taxSettings);

    const allOfficeApproved =
      esStandards.length > 0 && esStandards.every((s) => (s.approvalWorkflowInstance?.currentLevel ?? 0) >= 3);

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
      gross,
      net,
      tax,
      allOfficeApproved,
      contractForm: es.contractForm,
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
  taxSettings: TaxSettingDto,
): SemesterSummary[] {
  const bySemester = new Map<string, StandardEntity[]>();
  for (const s of standards) {
    if (!s.semester) continue;
    if (!bySemester.has(s.semesterId + '|' + s.semester.name)) {
      bySemester.set(s.semesterId + '|' + s.semester.name, []);
    }
    bySemester.get(s.semesterId + '|' + s.semester.name)!.push(s);
  }

  const results: SemesterSummary[] = [];

  for (const [semesterKey, semesterStandards] of bySemester) {
    const semesterId = semesterKey.split('|')[0];
    const semesterName = semesterKey.split('|')[1];
    const esSummary = buildStandardsGroupByEducationalSystem(
      semesterStandards,
      ratio,
      educationalSystems,
      moneyIndex,
      ctx,
      taxSettings,
    );

    results.push({
      semesterId: semesterId,
      semesterName: semesterName,
      totalStandardHours: round2(esSummary.reduce((sum, es) => sum + es.totalStandardHours, 0)),
      totalGross: round2(esSummary.reduce((sum, es) => sum + es.gross, 0)),
      totalTax: round2(esSummary.reduce((sum, es) => sum + es.tax, 0)),
      totalNet: round2(esSummary.reduce((sum, es) => sum + es.net, 0)),
      educationalSystems: esSummary,
    });
  }

  results.sort((a, b) => a.semesterName.localeCompare(b.semesterName));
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
  taxSettings: TaxSettingDto,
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

    const gross = round2(totalHours * money);
    const { net, tax } = calucateTax(gross, taxSettings);

    const allOfficeApproved =
      esProjects.length > 0 && esProjects.every((p) => (p.approvalWorkflowInstance?.currentLevel ?? 0) >= 3);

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
      gross,
      net,
      tax,
      allOfficeApproved,
      contractForm: es.contractForm,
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
  taxSettings: TaxSettingDto,
): ProjectBatchSummary[] {
  const byBatch = new Map<string, ProjectEntity[]>();
  for (const p of projects) {
    if (!p.projectBatchId) continue;
    if (!byBatch.has(p.projectBatchId)) {
      byBatch.set(p.projectBatchId, []);
    }
    byBatch.get(p.projectBatchId)!.push(p);
  }

  const results: ProjectBatchSummary[] = [];

  for (const [projectBatchId, batchProjects] of byBatch) {
    const esSummary = buildProjectsGroupByEducationalSystem(
      batchProjects,
      hoursMap,
      educationalSystems,
      moneyIndex,
      ctx,
      taxSettings,
    );

    const firstProject = batchProjects[0];
    const batchEntity = firstProject?.projectBatch;

    results.push({
      projectBatchId,
      projectBatchName: batchEntity?.name || '',
      totalProjectHours: round2(esSummary.reduce((sum, es) => sum + es.totalStandardHours, 0)),
      totalGross: round2(esSummary.reduce((sum, es) => sum + es.gross, 0)),
      totalTax: round2(esSummary.reduce((sum, es) => sum + es.tax, 0)),
      totalNet: round2(esSummary.reduce((sum, es) => sum + es.net, 0)),
      educationalSystems: esSummary,
    });
  }

  results.sort((a, b) => a.projectBatchName.localeCompare(b.projectBatchName));
  return results;
}
