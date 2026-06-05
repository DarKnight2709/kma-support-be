import { ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as path from 'path';
import { ContractEntity, ContractType } from 'src/database/entities/contract.entity';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { TeachingAssignmentsEntity } from 'src/database/entities/teaching-assignments.entity';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { calculateStandardHours } from 'src/shared/utils/standard-project-calculator';
import { formatDate, round2, sanitizeFilename } from 'src/shared/utils/utils';
import { DataSource, In, Repository } from 'typeorm';
import { SettingsHelperService } from '../../../settings/settings-helper.service';
import { ExportAppendixDto } from '../../contract.dto';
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
    @InjectRepository(ContractEntity)
    private readonly contractRepository: Repository<ContractEntity>,
    @InjectRepository(StandardEntity)
    private readonly standardRepository: Repository<StandardEntity>,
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

    const contracts = await this.contractRepository.find({
      where: {
        type: ContractType.INVITATION,
        semesterId: dto.semesterId,
        educationalSystemId: dto.educationalSystemId,
        visitingLecturerId: dto.visitingLecturerId,
        facultyDepartmentId: dto.facultyDepartmentId
          ? dto.facultyDepartmentId
          : !isAdmin
            ? In(permission.scope)
            : undefined,
        isSaved: true,
      },
      relations: {
        academicYear: true,
        semester: true,
        educationalSystem: true,
        facultyDepartment: true,
      },
      order: { createdAt: 'ASC' },
    });

    if (contracts.length === 0) {
      throw new NotFoundException('Không có hợp đồng giảng viên mời đã lưu phù hợp để xuất phụ lục');
    }

    const assignments = contracts.flatMap((contract) => this.getContractAssignments(contract));
    const standardIds = [
      ...new Set(assignments.map((assignment) => assignment.standardId).filter(Boolean)),
    ] as string[];
    const standards = standardIds.length
      ? await this.standardRepository.find({
          where: { id: In(standardIds) },
          relations: {
            semester: true,
            facultyDepartment: true,
          },
        })
      : [];
    const standardsById = new Map(standards.map((standard) => [standard.id, standard]));
    const standardHoursRatio = await this.settingsHelperService.getStandardHoursRatio();

    const transformedData = this.transformData(contracts, standardsById, standardHoursRatio);
    const buffer = this.buildWorkbook(transformedData);
    const firstContract = contracts[0];

    return {
      buffer,
      filename: this.generateFilename(dto, firstContract),
    };
  }

  private getContractAssignments(contract: ContractEntity): TeachingAssignmentsEntity[] {
    return (contract.lecturer?.teachingAssignments ?? []).filter(
      (assignment) => assignment.standard?.educationalSystemId === contract.educationalSystemId,
    );
  }

  private transformData(
    contracts: ContractEntity[],
    standardsById: Map<string, StandardEntity>,
    standardHoursRatio: Awaited<ReturnType<SettingsHelperService['getStandardHoursRatio']>>,
  ): Map<string, TransformedLecturerData<LecturerRow>> {
    const result = new Map<string, TransformedLecturerData<LecturerRow>>();
    const nameCount = new Map<string, number>();

    for (const contract of contracts) {
      const assignments = this.getContractAssignments(contract);
      const rawHours = assignments.map((assignment) =>
        calculateStandardHours(
          assignment.standard?.standardHours,
          standardHoursRatio,
          assignment.standard?.teachingAssignmentCount,
          assignment.role,
        ),
      );
      const rowHours = this.allocateTotal(Number(contract.standardHours), rawHours);
      const grossAmounts = this.allocateTotal(Number(contract.gross), rowHours);
      const taxAmounts = this.allocateTotal(Number(contract.tax), rowHours);
      const netAmounts = this.allocateTotal(Number(contract.net), rowHours);

      const rows = assignments.map((assignment, index) => {
        const standard = standardsById.get(assignment.standardId ?? '') ?? assignment.standard;

        return {
          stt: index + 1,
          hoVaTen: contract.lecturer.fullName,
          tenHocPhan: this.extractClassName(standard?.className ?? ''),
          tenLop: this.extractClassCode(standard?.className ?? ''),
          hocKy: standard?.semester?.name ?? contract.semester?.name ?? '',
          thoiGianThucHien: `${formatDate(assignment.standard?.startDate ?? standard?.startDate)} - ${formatDate(
            assignment.standard?.endDate ?? standard?.endDate,
          )}`,
          diaChi: contract.lecturer.currentAddress ?? '',
          soTiet: rowHours[index],
          hocVi: contract.lecturer.academicCredential?.name ?? '',
          heSoLuong: contract.lecturer.salaryCoefficient,
          mucThanhToan: Number(contract.lecturerInvitationMoney?.money ?? 0),
          thanhTien: grossAmounts[index],
          tienThue: taxAmounts[index],
          conLai: netAmounts[index],
        };
      });

      const key = this.buildUniqueKey(contract.lecturer.fullName, nameCount);
      result.set(key, {
        data: rows,
        startDate: formatDate(contract.startDate),
        endDate: formatDate(contract.endDate),
        contractNumber: contract.contractNumber,
        liquidationNumber: contract.liquidationNumber,
      });
    }

    return result;
  }

  private allocateTotal(total: number, weights: number[]): number[] {
    if (weights.length === 0) return [];

    const normalizedWeights = weights.some((weight) => weight > 0) ? weights : weights.map(() => 1);
    const totalWeight = normalizedWeights.reduce((sum, weight) => sum + weight, 0);
    let allocated = 0;

    return normalizedWeights.map((weight, index) => {
      if (index === normalizedWeights.length - 1) {
        return round2(total - allocated);
      }

      const value = round2((total * weight) / totalWeight);
      allocated = round2(allocated + value);
      return value;
    });
  }

  private generateFilename(dto: ExportAppendixDto, contract: ContractEntity): string {
    const parts = ['phu-luc-hop-dong'];

    if (contract.academicYear?.yearCode) parts.push(sanitizeFilename(contract.academicYear.yearCode));
    if (contract.semester) parts.push(sanitizeFilename(contract.semester.name));

    if (dto.educationalSystemId && contract.educationalSystem) {
      parts.push(
        sanitizeFilename(`${contract.educationalSystem.educationLevels}-${contract.educationalSystem.tuitions}`),
      );
    }

    if (dto.facultyDepartmentId && contract.facultyDepartment?.name) {
      parts.push(sanitizeFilename(contract.facultyDepartment.name));
    }

    if (dto.visitingLecturerId) {
      parts.push(sanitizeFilename(contract.lecturer.fullName));
    }

    return `${parts.join('-')}.xlsx`;
  }

  private extractClassCode(className: string): string {
    if (!className) return '';
    return className.match(/\(([^)]+)\)/)?.[1]?.trim() ?? '';
  }

  private extractClassName(className: string): string {
    if (!className) return '';
    return className.match(/^(.*?)\s*\(/)?.[1]?.trim() ?? className.trim();
  }
}
