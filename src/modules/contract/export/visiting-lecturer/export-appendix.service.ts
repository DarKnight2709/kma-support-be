import { ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { LecturerStandardsResult, VisitingLecturerQueryService } from 'src/shared/queries/visiting-lecturer-query';
import { formatContractNumber, formatDate, round2, sanitizeFilename } from 'src/shared/utils/utils';
import { DataSource } from 'typeorm';
import { calucateTax } from 'src/shared/queries/helpers/money-lookup.helper';
import { extractSemesterIds } from 'src/shared/utils/extractSemesterIds';
import { TaxSettingDto } from '../../../settings/dto/tax-setting';
import { ExportAppendixDto } from '../../contract.dto';
import { SettingsHelperService } from 'src/modules/settings/settings-helper.service';
import * as path from 'path';
import {
  BaseExcelExportService,
  BaseRowData,
  TransformedLecturerData,
} from '../base-service/base-excel-export.service';

type LecturerRow = BaseRowData & {
  tenHocPhan: string;
  tenLop: string;
  hocKy: string;
};

@Injectable()
export class ExportAppendixService extends BaseExcelExportService<LecturerRow> {
  readonly logger = new Logger(ExportAppendixService.name);
  readonly templatePath = path.join('./templates', 'phu-luc-hop-dong.xlsx');

  constructor(
    private readonly dataSource: DataSource,
    private readonly settingsHelperService: SettingsHelperService,
  ) {
    super();
  }

  async exportAppendix(
    dto: ExportAppendixDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ): Promise<{ buffer: Buffer; filename: string }> {
    if (dto.facultyDepartmentId && !isAdmin && !permission.scope.includes(dto.facultyDepartmentId)) {
      throw new ForbiddenException('Bạn không có quyền xuất phụ lục hợp đồng giảng viên mời ở khoa này');
    }

    const { semesterIds, semesters } = await extractSemesterIds(dto.semesterId, this.dataSource);
    const service = new VisitingLecturerQueryService(this.dataSource);
    const { data: res } = await service.queryWithStandards(
      {
        ...dto,
        semesterId: semesterIds,
        facultyDepartmentId: dto.facultyDepartmentId
          ? dto.facultyDepartmentId
          : !isAdmin
            ? permission.scope
            : undefined,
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

    if (!res?.length) {
      throw new NotFoundException('Không có hồ sơ giảng viên mời hợp lệ để xuất');
    }

    const taxSettings = await this.settingsHelperService.getTaxSetting();
    const transformedData = this.transformData(res, taxSettings);
    const buffer = this.buildWorkbook(transformedData);

    const firstStandard = res[0].firstVisitingStandards?.[0] ?? res[0].secondVisitingStandards?.[0];
    const filename = this.generateFilename(dto, {
      academicYearCode: firstStandard?.academicYear?.yearCode ?? '',
      semester: { id: semesters[0].id ?? '', name: semesters[0].name ?? '' },
      educationalSystem: {
        educationLevels: firstStandard?.educationalSystem?.educationLevels ?? '',
        tuitions: firstStandard?.educationalSystem?.tuitions ?? '',
      },
      facultyDepartment: { name: firstStandard?.facultyDepartment?.name ?? '' },
      lecturerName: res[0].fullName,
    });

    return { buffer, filename };
  }

  // ─── Transform ─────────────────────────────────────────────────────────────
  private transformData(
    lecturers: LecturerStandardsResult[],
    taxSettings: TaxSettingDto,
  ): Map<string, TransformedLecturerData<LecturerRow>> {
    const result = new Map<string, TransformedLecturerData<LecturerRow>>();
    const nameCount = new Map<string, number>();

    for (const item of lecturers) {
      const rows: LecturerRow[] = [...(item.firstVisitingStandards ?? []), ...(item.secondVisitingStandards ?? [])].map(
        (standard, index) => {
          const gross = round2(standard.educationalSystem.money * standard.standardHours);
          const { net, tax } = calucateTax(gross, taxSettings, item.educationalSystem?.tax === 0);

          return {
            stt: index + 1,
            hoVaTen: item.fullName,
            tenHocPhan: this.extractClassName(standard.className),
            tenLop: this.extractClassCode(standard.className),
            hocKy: standard.semester.name,
            thoiGianThucHien: `${formatDate(standard.startDate)} - ${formatDate(standard.endDate)}`,
            diaChi: item.currentAddress ?? '',
            soTiet: standard.standardHours,
            hocVi: item.academicCredential?.name ?? '',
            heSoLuong: item.salaryCoefficient,
            mucThanhToan: standard.educationalSystem?.money ?? 0,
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
    dto: ExportAppendixDto,
    standards: {
      academicYearCode?: string;
      semester?: { id: string; name: string };
      educationalSystem?: { educationLevels: string; tuitions: string };
      facultyDepartment?: { name: string };
      lecturerName?: string;
    },
  ): string {
    try {
      const parts = ['phu-luc-hop-dong'];

      if (standards.academicYearCode) parts.push(standards.academicYearCode);
      if (standards.semester) parts.push(sanitizeFilename(standards.semester.name));

      if (standards.educationalSystem && dto.educationalSystemId) {
        const part = `${standards.educationalSystem.educationLevels}-${standards.educationalSystem.tuitions}`;
        if (part) parts.push(sanitizeFilename(part));
      }

      if (standards.facultyDepartment?.name && dto.facultyDepartmentId) {
        parts.push(sanitizeFilename(standards.facultyDepartment.name));
      }

      if (standards.lecturerName && dto.visitingLecturerId) {
        parts.push(sanitizeFilename(standards.lecturerName));
      }

      return `${parts.join('-')}.xlsx`;
    } catch {
      return 'phu-luc-hop-dong.xlsx';
    }
  }

  // ─── String helpers ────────────────────────────────────────────────────────
  private extractClassCode(className: string): string {
    if (!className) return '';
    try {
      return className.match(/\(([^)]+)\)/)?.[1]?.trim() ?? '';
    } catch {
      return '';
    }
  }

  private extractClassName(className: string): string {
    if (!className) return '';
    try {
      return className.match(/^(.*?)\s*\(/)?.[1]?.trim() ?? className.trim();
    } catch {
      return className;
    }
  }
}
