import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ApprovalWorkflowInstanceEntity } from 'src/database/entities/approval-workflow-instance.entity';
import { ExpectedProjectContractDto, ProjectContractToApproveDto } from 'src/modules/project/project.dto';
import { ApprovalResourceType } from 'src/shared/approval/approval-workflow.types';
import { VisitingLecturerQueryService } from 'src/shared/queries/visiting-lecturer-query';
import { DataSource, Repository } from 'typeorm';
import { ProjectEntity } from 'src/database/entities/project.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { ProjectBatchEntity } from 'src/database/entities/project-batch.entity';
import { EntityStatus } from 'src/shared/enums/entity-status';
import { Gender } from 'src/shared/enums/gender.enum';
import { ContractEntity, ContractType } from 'src/database/entities/contract.entity';

@Injectable()
export class ContractProjectService {
  private readonly logger = new Logger(ContractProjectService.name);
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(ProjectEntity)
    private readonly projectRepo: Repository<ProjectEntity>,
    @InjectRepository(ProjectBatchEntity)
    private readonly projectBatchRepo: Repository<ProjectBatchEntity>,
    @InjectRepository(ContractEntity)
    private readonly contractRepo: Repository<ContractEntity>,
  ) {}

  // Hợp đồng dự kiến
  async getExpectedProjectContract(queryDto: ExpectedProjectContractDto) {
    try {
      const { page, limit, search, ...filters } = queryDto;

      const service = new VisitingLecturerQueryService(this.dataSource);
      const { data: paginatedResults, total: totalLecturers } = await service.queryWithProjects(filters, {
        includeDetailFields: true,
        includeStartEndDate: true,
        includeTotalHoursInYear: true,
      });

      return {
        data: paginatedResults,
        meta: {
          total: totalLecturers,
          page,
          limit,
          totalPages: 1,
        },
      };
    } catch (error) {
      this.logger.error('Lỗi khi lấy danh sách hợp đồng đồ án dự kiến', error);
      throw new BadRequestException('Lỗi không xác định khi lấy danh sách hợp đồng đồ án dự kiến');
    }
  }

  // Hợp đồng cần tài chính phê duyệt
  async getProjectContractToApprove(queryDto: ProjectContractToApproveDto) {
    try {
      const { page, limit, search, ...filters } = queryDto;

      const existProjects = filters.projectBatchId
        ? await this.hasProjectsBelowApprovalLevel(filters.projectBatchId, 2)
        : false;

      if (existProjects) {
        return {
          data: [],
          meta: {
            total: 0,
            page,
            limit,
            totalPages: 1,
          },
        };
      }

      const service = new VisitingLecturerQueryService(this.dataSource);
      const { data: paginatedResults, total: totalLecturers } = await service.queryWithProjects(
        { ...filters, isProjectPublished: true },
        {
          groupBy: 'educationalSystem',
          includeTotalHoursInYear: true,
          onlyTrainingApproved: true,
        },
      );

      return {
        data: paginatedResults,
        meta: {
          total: totalLecturers,
          page,
          limit,
          totalPages: 1,
        },
      };
    } catch (error) {
      this.logger.error('Lỗi khi lấy danh sách hợp đồng đồ án cần phê duyệt', error);
      throw new BadRequestException('Lỗi không xác định khi lấy danh sách hợp đồng đồ án cần phê duyệt');
    }
  }

  async saveContract(academicYearId: string, projectBatchId: string): Promise<void> {
    // 1. Kiểm tra xem kì học đó bị khoá chưa
    const projectBatch = await this.projectBatchRepo.findOne({
      where: { id: projectBatchId },
      relations: {
        academicYear: true,
      },
      select: {
        id: true,
        name: true,
        status: true,
        academicYearId: true,
        academicYear: {
          id: true,
          yearCode: true,
          status: true,
        },
      },
    });

    if (!projectBatch || projectBatch.academicYearId !== academicYearId) {
      throw new BadRequestException('Kỳ học không tồn tại');
    }

    if (projectBatch.status === EntityStatus.LOCKED || projectBatch.academicYear?.status === EntityStatus.LOCKED) {
      throw new BadRequestException('Hợp đồng của đợt đồ án này đã được lưu. Không thể chỉnh sửa!');
    }

    const existProjects = await this.hasProjectsBelowApprovalLevel(projectBatchId, 2);

    // Lần check này yêu cầu đào tạo duyệt toàn bộ rồi, vì các lớp giảng viên cơ hữu chỉ duyệt đến đào tạo còn tài chính không duyệt
    if (existProjects) {
      throw new BadRequestException('Các hợp đồng chưa được duyệt toàn bộ. Không thể lưu hợp đồng!');
    }

    // 2. Lấy đủ thông tin cần thiết để lưu hợp đồng
    const service = new VisitingLecturerQueryService(this.dataSource);
    const { data: paginatedResults } = await service.queryWithProjects(
      {
        academicYearId: academicYearId,
        projectBatchId: projectBatchId,
      },
      {
        groupBy: 'educationalSystem',
        includeTotalHoursInYear: true,
        onlyOfficeApproved: true,
        includeDetailFields: true,
        includeStartEndDate: true,
      },
    );

    // Lần check này để đảm bảo toàn bộ hợp đồng mời giảng đều được tài chính duyệt
    if (!paginatedResults || paginatedResults.length === 0) {
      throw new BadRequestException('Các hợp đồng chưa được duyệt toàn bộ. Không thể lưu hợp đồng!');
    }

    // 3. Lưu hợp đồng
    const contractsToSave = paginatedResults.map((result) => {
      return this.contractRepo.create({
        fullName: result.fullName,
        code: result.code,
        academyCode: result.academyCode,
        gender: result.gender as Gender,
        citizenId: result.citizenId,
        citizenIdIssueDate: result.citizenIdIssueDate,
        citizenIdIssuePlace: result.citizenIdIssuePlace,
        citizenIdFront: result.citizenIdFront,
        citizenIdBack: result.citizenIdBack,
        citizenIdAddress: result.citizenIdAddress,
        currentAddress: result.currentAddress,
        salaryCoefficient: result.salaryCoefficient,
        position: result.position,
        bankAccount: result.bankAccount,
        type: ContractType.PROJECT,
        bankName: result.bankName,
        bankBranch: result.bankBranch,
        taxCode: result.taxCode || '',
        facultyDepartment: result.facultyDepartment.code,
        projectBatch: projectBatch.name,
        yearCode: projectBatch.academicYear?.yearCode || '',
        educationSystem: [
          result.educationalSystem?.educationLevels || '',
          result.educationalSystem?.tuitions || '',
          result.educationalSystem?.studentCategory || '',
        ].join('|'),
        academicCredential: result.academicCredential.name,
        lecturerInvitationMoney: result.educationalSystem?.money,
        standardHours: result.educationalSystem?.totalStandardHours || 0,
        gross: result.educationalSystem?.gross || 0,
        tax: result.educationalSystem?.tax || 0,
        net: result.educationalSystem?.net || 0,
        startDate: result.startDate || new Date(),
        endDate: result.endDate || new Date(),
        phone: result.phone,
        email: result.email,
      });
    });

    await this.contractRepo.save(contractsToSave);

    // TODO: Sinh và lưu hợp đồng lên MinIO nếu cần

    // 4. Khoá đợt đồ án lại để không có sự tác động đến đợt đồ án đó nữa
    await this.projectBatchRepo.update({ id: projectBatchId }, { status: EntityStatus.LOCKED });
  }

  private async hasProjectsBelowApprovalLevel(projectBatchId: string, minLevel: number): Promise<boolean> {
    const count = await this.projectRepo
      .createQueryBuilder('project')
      .leftJoin(
        ApprovalWorkflowInstanceEntity,
        'approvalInstance',
        'approvalInstance.resource_id = project.id AND approvalInstance.resource_type = :resourceType',
        { resourceType: ApprovalResourceType.Project },
      )
      .where('project.project_batch_id = :projectBatchId', { projectBatchId })
      .andWhere('(approvalInstance.id IS NULL OR approvalInstance.current_level < :minLevel)', { minLevel })
      .getCount();

    return count > 0;
  }
}
