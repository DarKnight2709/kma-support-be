import { PersonInfoEntity } from 'src/database/base/person-info.entity';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { LectureInvitationMoneyEntity } from 'src/database/entities/lecture-invitation-money.entity';
import { ProjectLecturerHoursEntity } from 'src/database/entities/project-lecturer-hours.entity';
import { ProjectEntity } from 'src/database/entities/project.entity';
import { SettingsEntity, SettingsKeyEnum } from 'src/database/entities/settings.entity';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { SETTINGS_DEFAULT_VALUES } from 'src/modules/settings/constants/settings.constants';
import { TaxSettingDto } from 'src/modules/settings/dto/tax-setting';
import { DataSource, SelectQueryBuilder } from 'typeorm';
import { BaseQueryFilters, StandardHoursRatio } from '../types';

// ==================== COMMON DATA FETCHERS ====================

export async function fetchStandardHoursRatio(dataSource: DataSource): Promise<StandardHoursRatio> {
  const repo = dataSource.getRepository(SettingsEntity);
  const setting = await repo.findOne({ where: { key: SettingsKeyEnum.STANDARD_HOURS_RATIO } });

  if (!setting?.value) {
    return { numerator: 7, denominator: 3 }; // default ratio
  }

  return {
    numerator: Number(setting.value.numerator) || 7,
    denominator: Number(setting.value.denominator) || 3,
  };
}

export async function fetchTaxSettings(dataSource: DataSource): Promise<TaxSettingDto> {
  const repo = dataSource.getRepository(SettingsEntity);
  const setting = await repo.findOne({ where: { key: SettingsKeyEnum.TAX_SETTING } });

  if (!setting) {
    return SETTINGS_DEFAULT_VALUES.TAX_SETTING;
  }

  return setting.value;
}

export async function fetchMoneyTable(dataSource: DataSource): Promise<LectureInvitationMoneyEntity[]> {
  const repo = dataSource.getRepository(LectureInvitationMoneyEntity);
  return repo.find();
}

export async function fetchEducationalSystems(dataSource: DataSource): Promise<EducationalSystemEntity[]> {
  const repo = dataSource.getRepository(EducationalSystemEntity);
  return repo.find();
}

export async function fetchProjectLecturerHours(dataSource: DataSource): Promise<ProjectLecturerHoursEntity[]> {
  const repo = dataSource.getRepository(ProjectLecturerHoursEntity);
  return repo.find();
}

// ==================== COMMON FILTER BUILDERS ====================

export function applyStandardFilters(qb: SelectQueryBuilder<StandardEntity>, filters: BaseQueryFilters): void {
  if (filters.academicYearId) {
    qb.andWhere('s.academic_year_id = :academicYearId', { academicYearId: filters.academicYearId });
  }
  if (filters.semesterId) {
    if (Array.isArray(filters.semesterId)) {
      qb.andWhere('s.semester_id IN (:...semesterIds)', { semesterIds: filters.semesterId });
    } else {
      qb.andWhere('s.semester_id = :semesterId', { semesterId: filters.semesterId });
    }
  }
  if (filters.educationalSystemId) {
    qb.andWhere('s.educational_system_id = :educationalSystemId', {
      educationalSystemId: filters.educationalSystemId,
    });
  }
  if (filters.isStandardPublished !== undefined) {
    qb.andWhere('s.is_official = :isStandardPublished', {
      isStandardPublished: filters.isStandardPublished,
    });
  }
  if (filters.isApproved !== undefined) {
    filters.isApproved
      ? qb
          .leftJoin(
            'tbl_approval_workflow_instances',
            'sApprovalInstance',
            "sApprovalInstance.resource_id = s.id AND sApprovalInstance.resource_type = 'standard'",
          )
          .andWhere('sApprovalInstance.current_level >= :minApproval', { minApproval: 3 })
      : qb
          .leftJoin(
            'tbl_approval_workflow_instances',
            'sApprovalInstance',
            "sApprovalInstance.resource_id = s.id AND sApprovalInstance.resource_type = 'standard'",
          )
          .andWhere('(sApprovalInstance.id IS NULL OR sApprovalInstance.current_level < :minApproval)', {
            minApproval: 3,
          });
  }
}

export function applyProjectFilters(qb: SelectQueryBuilder<ProjectEntity>, filters: BaseQueryFilters): void {
  if (filters.academicYearId) {
    qb.andWhere('p.academic_year_id = :academicYearId', { academicYearId: filters.academicYearId });
  }
  if (filters.projectBatchId) {
    qb.andWhere('p.project_batch_id = :projectBatchId', { projectBatchId: filters.projectBatchId });
  }
  if (filters.educationalSystemId) {
    qb.andWhere('p.educational_system_id = :educationalSystemId', {
      educationalSystemId: filters.educationalSystemId,
    });
  }
  if (filters.isProjectPublished !== undefined) {
    qb.andWhere('p.is_published = :isPublished', { isPublished: filters.isProjectPublished });
  }
  if (filters.isApproved !== undefined) {
    filters.isApproved
      ? qb
          .leftJoin(
            'tbl_approval_workflow_instances',
            'pApprovalInstance',
            "pApprovalInstance.resource_id = p.id AND pApprovalInstance.resource_type = 'project'",
          )
          .andWhere('pApprovalInstance.current_level >= :minApproval', { minApproval: 3 })
      : qb
          .leftJoin(
            'tbl_approval_workflow_instances',
            'pApprovalInstance',
            "pApprovalInstance.resource_id = p.id AND pApprovalInstance.resource_type = 'project'",
          )
          .andWhere('(pApprovalInstance.id IS NULL OR pApprovalInstance.current_level < :minApproval)', {
            minApproval: 3,
          });
  }
}

// ==================== COMMON MAPPING HELPERS ====================

/**
 * Trích xuất thông tin chi tiết từ PersonInfoEntity (chung cho User và VisitingLecturer)
 */
export function extractDetailInfo(person: PersonInfoEntity) {
  return {
    email: person.email,
    phone: person.phone,
    academyCode: person.academyCode,
    workPlace: person.workPlace,
    citizenId: person.citizenId,
    citizenIdAddress: person.citizenIdAddress,
    currentAddress: person.currentAddress,
    position: person.position,
    bankAccount: person.bankAccount,
    bankName: person.bankName,
    bankBranch: person.bankBranch,
    taxCode: person.taxCode,
    citizenIdIssueDate: person.citizenIdIssueDate,
    citizenIdIssuePlace: person.citizenIdIssuePlace,
    citizenIdFront: person.citizenIdFront,
    citizenIdBack: person.citizenIdBack,
  };
}
