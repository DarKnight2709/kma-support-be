import { ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { LecturerProjectsResult, VisitingLecturerQueryService } from 'src/shared/queries/visiting-lecturer-query';
import { formatContractNumber, formatDate, round2, sanitizeFilename } from 'src/shared/utils/utils';
import { DataSource } from 'typeorm';
import { calucateTax } from 'src/shared/queries/helpers/money-lookup.helper';
import { TaxSettingDto } from '../../../settings/dto/tax-setting';
import { ExportAppendixProjectDto } from '../../contract.dto';
import { SettingsHelperService } from 'src/modules/settings/settings-helper.service';
import * as path from 'path';
import {
  BaseExcelExportService,
  BaseRowData,
  TransformedLecturerData,
} from '../base-service/base-excel-export.service';

type ProjectRow = BaseRowData & {
  tenDoAn: string;
  sinhVienThucHien: string;
  dotDoAn: string;
};

@Injectable()
export class ExportAppendixProjectService extends BaseExcelExportService<ProjectRow> {
  readonly logger = new Logger(ExportAppendixProjectService.name);
  readonly templatePath = path.join('./templates', 'phu-luc-hop-dong-do-an.xlsx');

  constructor(
    private readonly dataSource: DataSource,
    private readonly settingsHelperService: SettingsHelperService,
  ) {
    super();
  }

  async exportAppendixProject(
    dto: ExportAppendixProjectDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ): Promise<{ buffer: Buffer; filename: string }> {
    if (dto.facultyDepartmentId && !isAdmin && !permission.scope.includes(dto.facultyDepartmentId)) {
      throw new ForbiddenException('Bạn không có quyền xuất phụ lục hợp đồng đồ án ở khoa này');
    }

    const service = new VisitingLecturerQueryService(this.dataSource);
    const { data: projectsData } = await service.queryWithProjects(
      {
        ...dto,
        facultyDepartmentId: dto.facultyDepartmentId
          ? dto.facultyDepartmentId
          : !isAdmin
            ? permission.scope
            : undefined,
        isProjectPublished: true,
        isVisitingLecturerApproved: true,
      },
      {
        groupBy: 'educationalSystem',
        includeDetailFields: true,
        includeDetail: true,
        includeContractNumbers: true,
        includeStartEndDate: true,
        onlyOfficeApproved: true,
      },
    );

    const taxSettings = await this.settingsHelperService.getTaxSetting();
    const transformedData = this.transformData(projectsData, taxSettings);
    const buffer = this.buildWorkbook(transformedData);

    const firstProject = projectsData[0].firstVisitingProjects?.[0] ?? projectsData[0].secondVisitingProjects?.[0];
    const filename = this.generateFilename(dto, {
      academicYearCode: firstProject?.academicYear?.yearCode ?? '',
      projectBatchName: firstProject?.projectBatch?.name ?? '',
      educationalSystem: {
        educationLevels: firstProject?.educationalSystem?.educationLevels ?? '',
        tuitions: firstProject?.educationalSystem?.tuitions ?? '',
      },
      facultyDepartment: { name: firstProject?.facultyDepartment?.name ?? '' },
      lecturerName: projectsData[0].fullName,
    });

    return { buffer, filename };
  }

  // ─── Transform ─────────────────────────────────────────────────────────────
  private transformData(
    lecturers: LecturerProjectsResult[],
    taxSettings: TaxSettingDto,
  ): Map<string, TransformedLecturerData<ProjectRow>> {
    const result = new Map<string, TransformedLecturerData<ProjectRow>>();
    const nameCount = new Map<string, number>();

    for (const item of lecturers) {
      const rows: ProjectRow[] = [...(item.firstVisitingProjects ?? []), ...(item.secondVisitingProjects ?? [])].map(
        (project, index) => {
          const gross = round2(project.educationalSystem.money * project.standardHours);
          const { net, tax } = calucateTax(gross, taxSettings, item.educationalSystem?.tax === 0);

          return {
            stt: index + 1,
            hoVaTen: item.fullName,
            tenDoAn: project.topicName,
            sinhVienThucHien: project.studentName,
            dotDoAn: project.projectBatch.name,
            thoiGianThucHien: `${formatDate(project.startDate)} - ${formatDate(project.endDate)}`,
            diaChi: item.currentAddress ?? '',
            soTiet: project.standardHours,
            hocVi: item.academicCredential?.name ?? '',
            heSoLuong: item.salaryCoefficient,
            mucThanhToan: project.educationalSystem?.money ?? 0,
            thanhTien: gross ?? 0,
            tienThue: tax ?? 0,
            conLai: net ?? 0,
          };
        },
      );

      const key = this.buildUniqueKey(item.fullName, nameCount);
      result.set(key, {
        data: rows,
        startDate: item.startDate ? formatDate(item.startDate) : '',
        endDate: item.endDate ? formatDate(item.endDate) : '',
        contractNumber: formatContractNumber(
          item.educationalSystem?.firstCharacter,
          item.educationalSystem?.contractNumber,
          item.educationalSystem?.lastCharacter,
        ),
        liquidationNumber: formatContractNumber(
          item.educationalSystem?.firstCharacter,
          item.educationalSystem?.liquidationNumber,
          item.educationalSystem?.lastCharacter,
        ),
      });
    }

    return result;
  }

  // ─── Filename ──────────────────────────────────────────────────────────────
  private generateFilename(
    dto: ExportAppendixProjectDto,
    projects: {
      academicYearCode?: string;
      projectBatchName?: string;
      educationalSystem?: { educationLevels: string; tuitions: string };
      facultyDepartment?: { name: string };
      lecturerName?: string;
    },
  ): string {
    const parts = ['phu-luc-hop-dong-do-an'];

    if (projects.academicYearCode) parts.push(projects.academicYearCode);
    if (projects.projectBatchName) parts.push(sanitizeFilename(projects.projectBatchName));

    if (projects.educationalSystem && dto.educationalSystemId) {
      const part = `${projects.educationalSystem.educationLevels}-${projects.educationalSystem.tuitions}`;
      if (part) parts.push(sanitizeFilename(part));
    }

    if (projects.facultyDepartment?.name && dto.facultyDepartmentId) {
      parts.push(sanitizeFilename(projects.facultyDepartment.name));
    }

    if (projects.lecturerName && dto.visitingLecturerId) {
      parts.push(sanitizeFilename(projects.lecturerName));
    }

    return `${parts.join('-')}.xlsx`;
  }
}
