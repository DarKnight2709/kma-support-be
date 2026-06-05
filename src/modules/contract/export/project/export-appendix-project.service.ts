import { ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as path from 'path';
import { ContractEntity, ContractType } from 'src/database/entities/contract.entity';
import { ProjectLecturerHoursEntity } from 'src/database/entities/project-lecturer-hours.entity';
import { ProjectEntity } from 'src/database/entities/project.entity';
import { TeachingAssignmentsEntity } from 'src/database/entities/teaching-assignments.entity';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { calculateProjectHours } from 'src/shared/utils/standard-project-calculator';
import { formatDate, round2, sanitizeFilename } from 'src/shared/utils/utils';
import { In, Repository } from 'typeorm';
import { ExportAppendixProjectDto } from '../../contract.dto';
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
    @InjectRepository(ContractEntity)
    private readonly contractRepository: Repository<ContractEntity>,
    @InjectRepository(ProjectEntity)
    private readonly projectRepository: Repository<ProjectEntity>,
    @InjectRepository(ProjectLecturerHoursEntity)
    private readonly projectLecturerHoursRepository: Repository<ProjectLecturerHoursEntity>,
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

    const contracts = await this.contractRepository.find({
      where: {
        type: ContractType.PROJECT,
        projectBatchId: dto.projectBatchId,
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
        projectBatch: true,
        educationalSystem: true,
        facultyDepartment: true,
      },
      order: { createdAt: 'ASC' },
    });

    if (contracts.length === 0) {
      throw new NotFoundException('Không có hợp đồng đồ án đã lưu phù hợp để xuất phụ lục');
    }

    const assignments = contracts.flatMap((contract) => this.getContractAssignments(contract));
    const projectIds = [...new Set(assignments.map((assignment) => assignment.projectId).filter(Boolean))] as string[];
    const [projects, projectLecturerHours]: [ProjectEntity[], ProjectLecturerHoursEntity[]] = await Promise.all([
      projectIds.length
        ? this.projectRepository.find({
            where: { id: In(projectIds) },
            relations: {
              projectBatch: true,
              facultyDepartment: true,
            },
          })
        : [],
      this.projectLecturerHoursRepository.find(),
    ]);
    const projectsById = new Map<string, ProjectEntity>(projects.map((project) => [project.id, project]));
    const projectLecturerHoursByEducationalSystemId = new Map(
      projectLecturerHours.map((item) => [item.educationalSystemId, item]),
    );

    const transformedData = this.transformData(contracts, projectsById, projectLecturerHoursByEducationalSystemId);
    const buffer = this.buildWorkbook(transformedData);

    return {
      buffer,
      filename: this.generateFilename(dto, contracts[0]),
    };
  }

  private getContractAssignments(contract: ContractEntity): TeachingAssignmentsEntity[] {
    return (contract.lecturer?.teachingAssignments ?? []).filter(
      (assignment) => assignment.project?.educationalSystemId === contract.educationalSystemId,
    );
  }

  private transformData(
    contracts: ContractEntity[],
    projectsById: Map<string, ProjectEntity>,
    projectLecturerHoursByEducationalSystemId: Map<string, ProjectLecturerHoursEntity>,
  ): Map<string, TransformedLecturerData<ProjectRow>> {
    const result = new Map<string, TransformedLecturerData<ProjectRow>>();
    const nameCount = new Map<string, number>();

    for (const contract of contracts) {
      const assignments = this.getContractAssignments(contract);
      const projectLecturerHours = projectLecturerHoursByEducationalSystemId.get(contract.educationalSystemId);
      const rawHours = assignments.map((assignment) =>
        calculateProjectHours(projectLecturerHours, assignment.project?.teachingAssignmentCount, assignment.role),
      );
      const rowHours = this.allocateTotal(Number(contract.standardHours), rawHours);
      const grossAmounts = this.allocateTotal(Number(contract.gross), rowHours);
      const taxAmounts = this.allocateTotal(Number(contract.tax), rowHours);
      const netAmounts = this.allocateTotal(Number(contract.net), rowHours);

      const rows = assignments.map((assignment, index) => {
        const project = projectsById.get(assignment.projectId ?? '') ?? assignment.project;

        return {
          stt: index + 1,
          hoVaTen: contract.lecturer.fullName,
          tenDoAn: project?.topicName ?? '',
          sinhVienThucHien: project?.studentName ?? '',
          dotDoAn: project?.projectBatch?.name ?? contract.projectBatch?.name ?? '',
          thoiGianThucHien: `${formatDate(assignment.project?.startDate ?? project?.startDate)} - ${formatDate(
            assignment.project?.endDate ?? project?.endDate,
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

  private generateFilename(dto: ExportAppendixProjectDto, contract: ContractEntity): string {
    const parts = ['phu-luc-hop-dong-do-an'];

    if (contract.projectBatch?.name) parts.push(sanitizeFilename(contract.projectBatch.name));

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
}
