import { BadRequestException, ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { ApprovalResourceType } from 'src/shared/approval/approval-workflow.types';
import { VisitingLecturerQueryService } from 'src/shared/queries/visiting-lecturer-query';
import { DataSource, Repository } from 'typeorm';
import { ContractToApproveDto, ExpectedContractDto } from '../../visiting-lecturer/visiting-lecturer.dto';
import { extractSemesterIds } from 'src/shared/utils/extractSemesterIds';
import { InjectRepository } from '@nestjs/typeorm';
import { SemesterEntity } from 'src/database/entities/semester.entity';
import { ContractEntity, ContractType } from 'src/database/entities/contract.entity';
import { EntityStatus } from 'src/shared/enums/entity-status';
import { Gender } from 'src/shared/enums/gender.enum';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { ApprovalWorkflowInstanceEntity } from 'src/database/entities/approval-workflow-instance.entity';

@Injectable()
export class ContractService {
  private readonly logger = new Logger(ContractService.name);

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(StandardEntity)
    private readonly standardRepo: Repository<StandardEntity>,
    @InjectRepository(SemesterEntity)
    private readonly semesterRepo: Repository<SemesterEntity>,
    @InjectRepository(ContractEntity)
    private readonly contractRepo: Repository<ContractEntity>,
  ) {}

  // Lấy danh sách hợp đồng cho tài chính duyệt
  async getContractToApproveRefactored(queryDto: ContractToApproveDto) {
    try {
      const { page, limit, search, semesterId, ...filters } = queryDto;

      const { semesterIds } = await extractSemesterIds(semesterId, this.dataSource);

      const existStandards = await this.hasStandardsBelowApprovalLevel(semesterIds, 2);

      if (existStandards) {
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
      const { data: paginatedResults, total: totalLecturers } = await service.queryWithStandards(
        {
          ...filters,
          semesterId: semesterIds,
        },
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
      this.logger.error('Lỗi khi lấy danh sách hợp đồng cần duyệt', error);
      throw new BadRequestException('Lỗi không xác định khi lấy danh sách hợp đồng cần duyệt');
    }
  }

  // Lấy danh sách hợp đồng dự kiến
  async getExpectedContractRefactored(
    queryDto: ExpectedContractDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    if (queryDto.facultyDepartmentId && !isAdmin && !permission.scope.includes(queryDto.facultyDepartmentId)) {
      throw new ForbiddenException('Bạn không có quyền thực hiện hành động này');
    }
    try {
      const { page, limit, search, semesterId, ...filters } = queryDto;

      const { semesterIds } = await extractSemesterIds(semesterId, this.dataSource);

      const service = new VisitingLecturerQueryService(this.dataSource);
      const { data: paginatedResults, total: totalLecturers } = await service.queryWithStandards(
        {
          ...filters,
          semesterId: semesterIds,
          facultyDepartmentId: filters.facultyDepartmentId
            ? filters.facultyDepartmentId
            : !isAdmin
              ? permission.scope
              : undefined,
        },
        {
          includeDetailFields: true,
          includeTotalHoursInYear: true,
          includeStartEndDate: true,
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
      this.logger.error('Lỗi khi lấy danh sách hợp đồng đồ án dự kiến', error);
      throw new BadRequestException('Lỗi không xác định khi lấy danh sách hợp đồng đồ án dự kiến');
    }
  }

  async saveContract(academicYearId: string, semesterId: string): Promise<void> {
    // 1. Kiểm tra xem kì học đó bị khoá chưa
    const semester = await this.semesterRepo.findOne({
      where: { id: semesterId },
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

    if (!semester || semester.academicYearId !== academicYearId) {
      throw new BadRequestException('Kỳ học không tồn tại');
    }

    if (semester.status === EntityStatus.LOCKED || semester.academicYear?.status === EntityStatus.LOCKED) {
      throw new BadRequestException('Hợp đồng của học kỳ này đã được lưu. Không thể chỉnh sửa!');
    }

    // Lần check này yêu cầu đào tạo duyệt toàn bộ rồi, vì các lớp giảng viên cơ hữu chỉ duyệt đến đào tạo còn tài chính không duyệt
    const existStandards = await this.hasStandardsBelowApprovalLevel([semesterId], 2);

    if (existStandards) {
      throw new BadRequestException('Các hợp đồng chưa được duyệt toàn bộ. Không thể lưu hợp đồng!');
    }

    // 2. Lấy đủ thông tin cần thiết để lưu hợp đồng
    const { semesterIds } = await extractSemesterIds(semesterId, this.dataSource);
    const service = new VisitingLecturerQueryService(this.dataSource);
    const { data: paginatedResults } = await service.queryWithStandards(
      {
        academicYearId: academicYearId,
        semesterId: semesterIds,
      },
      {
        groupBy: 'educationalSystem',
        includeTotalHoursInYear: true,
        includeStartEndDate: true,
        onlyOfficeApproved: true,
        includeDetailFields: true,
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
        bankName: result.bankName,
        type: ContractType.INVITATION,
        bankBranch: result.bankBranch,
        taxCode: result.taxCode || '',
        facultyDepartment: result.facultyDepartment.code,
        semester: semester.name,
        yearCode: semester.academicYear?.yearCode,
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

    // 4. Khoá học kỳ lại để không có sự tác động đến học kỳ đó nữa
    await this.semesterRepo.update({ id: semesterId }, { status: EntityStatus.LOCKED });
  }

  private async hasStandardsBelowApprovalLevel(semesterIds: string[], minLevel: number): Promise<boolean> {
    const count = await this.standardRepo
      .createQueryBuilder('standard')
      .leftJoin(
        ApprovalWorkflowInstanceEntity,
        'approvalInstance',
        'approvalInstance.resource_id = standard.id AND approvalInstance.resource_type = :resourceType',
        { resourceType: ApprovalResourceType.Standard },
      )
      .where('standard.semester_id IN (:...semesterIds)', { semesterIds })
      .andWhere('(approvalInstance.id IS NULL OR approvalInstance.current_level < :minLevel)', { minLevel })
      .getCount();

    return count > 0;
  }
}
