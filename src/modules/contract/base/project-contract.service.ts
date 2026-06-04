import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AcademicCredentialsEntity } from 'src/database/entities/academic-credentials.entity';
import { ContractEntity } from 'src/database/entities/contract.entity';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { LectureInvitationMoneyEntity } from 'src/database/entities/lecture-invitation-money.entity';
import { ProfessionalRankEntity } from 'src/database/entities/professional-rank.entity';
import { ProjectBatchEntity } from 'src/database/entities/project-batch.entity';
import { ProjectLecturerHoursEntity } from 'src/database/entities/project-lecturer-hours.entity';
import { ProjectEntity } from 'src/database/entities/project.entity';
import { SemesterEntity } from 'src/database/entities/semester.entity';
import { SubjectEntity } from 'src/database/entities/subject.entity';
import { TeachingAssignmentsEntity } from 'src/database/entities/teaching-assignments.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import {
  ExpectedProjectContractDto,
  VistingLecturerProjectStatisticsDto,
} from 'src/modules/contract/dtos/project-contract.dto';
import { SettingsHelperService } from 'src/modules/settings/settings-helper.service';
import { selectFields } from 'src/shared/utils/select-fields';
import {
  buildMoneyLookupIndex,
  calculateProjectHours,
  calculateStartDateEndDate,
  calucateTax,
  findMoney,
} from 'src/shared/utils/standard-project-calculator';
import { Brackets, DataSource, Repository } from 'typeorm';
import { round2 } from 'src/shared/utils/utils';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';

@Injectable()
export class ProjectContractService {
  private readonly logger = new Logger(ProjectContractService.name);
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(ProjectEntity)
    private readonly projectRepo: Repository<ProjectEntity>,
    @InjectRepository(ProjectBatchEntity)
    private readonly projectBatchRepo: Repository<ProjectBatchEntity>,
    @InjectRepository(ContractEntity)
    private readonly contractRepo: Repository<ContractEntity>,
    @InjectRepository(VisitingLecturerEntity)
    private readonly visitingLecturerRepo: Repository<VisitingLecturerEntity>,
    @InjectRepository(LectureInvitationMoneyEntity)
    private readonly lecturerInvitationMoneyRepo: Repository<LectureInvitationMoneyEntity>,
    private readonly settingHelperService: SettingsHelperService,
    @InjectRepository(ProjectLecturerHoursEntity)
    private readonly projectLecturerHoursRepository: Repository<ProjectLecturerHoursEntity>,
  ) {}

  // Hợp đồng dự kiến
  async getExpectedProjectContract(
    queryDto: ExpectedProjectContractDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    const { visitingLecturerId, educationalSystemId, projectBatchId, facultyDepartmentId, search, page, limit } =
      queryDto;

    const qb = this.visitingLecturerRepo
      .createQueryBuilder('vl')
      // Select lấy các trường cần thiết
      .select([
        ...selectFields<VisitingLecturerEntity>('vl', [
          'id',
          'fullName',
          'code',
          'position',
          'taxCode',
          'phone',
          'email',
          'salaryCoefficient',
          'areTeaching',
          'bankName',
          'bankAccount',
          'bankBranch',
          'citizenId',
          'academicCredentialId',
          'subjectId',
          'professionalRankId',
        ]),
        ...selectFields<AcademicCredentialsEntity>('ac', ['id', 'name']),
        ...selectFields<ProfessionalRankEntity>('pr', ['id', 'name']),
        ...selectFields<SubjectEntity>('sub', ['id', 'name', 'code']),
        ...selectFields<TeachingAssignmentsEntity>('ta', ['id', 'role', 'projectId']),
        ...selectFields<ProjectEntity>('prj', [
          'id',
          'studentName',
          'studentCode',
          'topicName',
          'startDate',
          'endDate',
          'educationalSystemId',
        ]),
      ])
      // JOIN để lọc chỉ lấy giảng viên có ít nhất 1 phân công
      .innerJoin('vl.teachingAssignments', 'ta')
      // JOIN vào project để lọc theo semesterId và educationalSystemId
      .innerJoin(
        'ta.project',
        'prj',
        'prj.projectBatchId = :projectBatchId AND prj.educationalSystemId = :educationalSystemId AND prj.isPublished = :isPublished',
        { projectBatchId, educationalSystemId, isPublished: true },
      )
      .loadRelationCountAndMap('prj.teachingAssignmentCount', 'prj.teachingAssignments')
      .leftJoin('vl.academicCredential', 'ac')
      .leftJoin('vl.professionalRank', 'pr')
      .leftJoin('vl.subject', 'sub');

    // Lọc theo visitingLecturerId nếu có
    if (visitingLecturerId) {
      qb.andWhere('vl.id = :visitingLecturerId', { visitingLecturerId });
    }

    // Lọc theo khoa/phòng ban nếu có
    const facultyDepartmentFilter = facultyDepartmentId
      ? [facultyDepartmentId]
      : isAdmin
        ? undefined
        : permission.scope;
    if (facultyDepartmentFilter) {
      qb.andWhere(
        new Brackets((qb2) => {
          qb2
            // Thuộc khoa trực tiếp (subjectId null, facultyDepartmentId trên PersonInfoEntity)
            .where('vl.facultyDepartmentId IN (:...facultyDepartmentFilter)', { facultyDepartmentFilter })
            // Hoặc thuộc bộ môn thuộc khoa đó
            .orWhere('sub.facultyDepartmentId IN (:...facultyDepartmentFilter)', { facultyDepartmentFilter });
        }),
      );
    }

    // Tìm kiếm theo tên hoặc mã
    if (search) {
      const keyword = `%${search}%`;
      qb.andWhere(
        new Brackets((qb2) => {
          qb2.where('vl.fullName ILIKE :keyword', { keyword }).orWhere('vl.code ILIKE :keyword', { keyword });
        }),
      );
    }

    // Tránh duplicate do nhiều teachingAssignment
    qb.distinct(true);

    const [data, total] = await qb
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    const projectLecturerHours = await this.projectLecturerHoursRepository.findOneBy({ educationalSystemId });
    const taxSetting = await this.settingHelperService.getTaxSetting();

    type QueryFilterLectureInvitationMoneyType = {
      educationalSystemId: string;
      academicCredentialId: string;
    };

    const queryFilterLectureInvitationMoney = Array.from(
      data
        .flatMap((lecturer) =>
          lecturer.teachingAssignments.flatMap((teachingAssignment) => {
            if (!teachingAssignment.project?.educationalSystemId) {
              return [];
            }

            return [
              {
                educationalSystemId: teachingAssignment.project.educationalSystemId,
                academicCredentialId: lecturer.academicCredentialId,
              },
            ];
          }),
        )
        .reduce((map, item) => {
          const key = `${item.educationalSystemId}:${item.academicCredentialId}`;
          map.set(key, item);
          return map;
        }, new Map<string, QueryFilterLectureInvitationMoneyType>())
        .values(),
    );

    const lecturerInvitationMoneys = await this.lecturerInvitationMoneyRepo.find({
      where: queryFilterLectureInvitationMoney,
    });

    const lecturerInvitationMoneysMap = buildMoneyLookupIndex(lecturerInvitationMoneys);

    return {
      data: data.map((l) => {
        const { startDate, endDate } = calculateStartDateEndDate(l.teachingAssignments, {
          addDayToEndDate: true,
          isProject: true,
        });

        const totalStandardHours = l.teachingAssignments.reduce((sum, ta) => {
          const standardHours = calculateProjectHours(
            projectLecturerHours,
            ta.project?.teachingAssignmentCount,
            ta.role,
          );

          return sum + standardHours;
        }, 0);

        const gross = l.teachingAssignments.reduce((sum, ta) => {
          const lectureInvitationMoney = findMoney(
            lecturerInvitationMoneysMap,
            educationalSystemId,
            l.academicCredentialId,
            l.salaryCoefficient,
            l.professionalRankId,
          );

          const standardHours = calculateProjectHours(
            projectLecturerHours,
            ta.standard?.teachingAssignmentCount,
            ta.role,
          );

          return sum + lectureInvitationMoney.money * standardHours;
        }, 0);

        const { tax, net } = calucateTax(gross, taxSetting);

        return {
          ...l,
          startDate,
          endDate,
          totalStandardHours: round2(totalStandardHours),
          gross,
          tax,
          net,
        };
      }),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // Hợp đồng cần tài chính phê duyệt
  // async getProjectContractToApprove(queryDto: ProjectContractToApproveDto) {
  //   try {
  //     const { page, limit, search, ...filters } = queryDto;
  //
  //     const existProjects = filters.projectBatchId
  //       ? await this.hasProjectsBelowApprovalLevel(filters.projectBatchId, 2)
  //       : false;
  //
  //     if (existProjects) {
  //       return {
  //         data: [],
  //         meta: {
  //           total: 0,
  //           page,
  //           limit,
  //           totalPages: 1,
  //         },
  //       };
  //     }
  //
  //     const service = new VisitingLecturerQueryService(this.dataSource);
  //     const { data: paginatedResults, total: totalLecturers } = await service.queryWithProjects(
  //       { ...filters, isProjectPublished: true },
  //       {
  //         groupBy: 'educationalSystem',
  //         includeTotalHoursInYear: true,
  //         onlyTrainingApproved: true,
  //       },
  //     );
  //
  //     return {
  //       data: paginatedResults,
  //       meta: {
  //         total: totalLecturers,
  //         page,
  //         limit,
  //         totalPages: 1,
  //       },
  //     };
  //   } catch (error) {
  //     this.logger.error('Lỗi khi lấy danh sách hợp đồng đồ án cần phê duyệt', error);
  //     throw new BadRequestException('Lỗi không xác định khi lấy danh sách hợp đồng đồ án cần phê duyệt');
  //   }
  // }

  // Thống kê đồ án mời theo giảng viên mời trong hợp đồng đồ án
  async getVisitingLecturerProjectStatistics(queryDto: VistingLecturerProjectStatisticsDto) {
    const { visitingLecturerId, educationalSystemId, projectBatchId, facultyDepartmentId, page, limit } = queryDto;

    const projectBatchIds = projectBatchId
      ? [projectBatchId]
      : await this.projectBatchRepo
          .find({ where: { academicYearId: queryDto.academicYearId } })
          .then((projectBatches) => projectBatches.map((pb) => pb.id));

    const qb = this.visitingLecturerRepo
      .createQueryBuilder('vl')
      // Select lấy các trường cần thiết
      .select([
        ...selectFields<VisitingLecturerEntity>('vl', [
          'id',
          'fullName',
          'code',
          'academicCredentialId',
          'facultyDepartmentId',
          'subjectId',
          'professionalRankId',
        ]),
        ...selectFields<FacultyDepartmentEntity>('fd', ['id', 'name', 'code']),
        ...selectFields<FacultyDepartmentEntity>('fdprj', ['id', 'name', 'code']),
        ...selectFields<AcademicCredentialsEntity>('ac', ['id', 'name']),
        ...selectFields<ProfessionalRankEntity>('pr', ['id', 'name']),
        ...selectFields<SubjectEntity>('sub', ['id', 'name', 'code']),
        ...selectFields<TeachingAssignmentsEntity>('ta', ['id', 'role', 'projectId']),
        ...selectFields<ProjectEntity>('prj', [
          'id',
          'studentName',
          'studentCode',
          'topicName',
          'lecturerName',
          'decisionNumber',
          'startDate',
          'endDate',
          'educationalSystemId',
          'projectBatchId',
          'facultyDepartmentId',
        ]),
        ...selectFields<EducationalSystemEntity>('es', ['id', 'educationLevels', 'tuitions', 'studentCategory']),
        ...selectFields<SemesterEntity>('projectBatch', ['id', 'name', 'status']),
      ])
      // JOIN để lọc chỉ lấy giảng viên có ít nhất 1 phân công
      .innerJoin('vl.teachingAssignments', 'ta')
      // JOIN vào standard để lọc theo projectBatchId và educationalSystemId
      .innerJoin(
        'ta.project',
        'prj',
        `prj.projectBatchId IN (:...projectBatchIds) ${educationalSystemId ? ` AND prj.educationalSystemId = :educationalSystemId` : ''} AND prj.isPublished = :isPublished`,
        {
          projectBatchIds,
          educationalSystemId,
          isPublished: true,
        },
      )
      .loadRelationCountAndMap('prj.teachingAssignmentCount', 'prj.teachingAssignments')
      .leftJoin('prj.educationalSystem', 'es')
      .leftJoin('prj.projectBatch', 'projectBatch')
      .leftJoin('prj.facultyDepartment', 'fdprj')
      .leftJoin('vl.academicCredential', 'ac')
      .leftJoin('vl.professionalRank', 'pr')
      .leftJoin('vl.facultyDepartment', 'fd')
      .leftJoin('vl.subject', 'sub');

    // Lọc theo visitingLecturerId nếu có
    if (visitingLecturerId) {
      qb.andWhere('vl.id = :visitingLecturerId', { visitingLecturerId });
    }

    // Lọc theo khoa/phòng ban nếu có
    if (facultyDepartmentId) {
      qb.andWhere(
        new Brackets((qb2) => {
          qb2
            // Thuộc khoa trực tiếp (subjectId null, facultyDepartmentId trên PersonInfoEntity)
            .where('vl.facultyDepartmentId = :facultyDepartmentId', { facultyDepartmentId })
            // Hoặc thuộc bộ môn thuộc khoa đó
            .orWhere('sub.facultyDepartmentId = :facultyDepartmentId', { facultyDepartmentId });
        }),
      );
    }

    // Tránh duplicate do nhiều teachingAssignment
    qb.distinct(true);

    const [data, total] = await qb
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    const projectLecturerHours = await this.projectLecturerHoursRepository.find();
    const projectLecturerHoursMap = projectLecturerHours.reduce((map, plh) => {
      map.set(plh.educationalSystemId, plh);
      return map;
    }, new Map<string, ProjectLecturerHoursEntity>());

    return {
      data: data.map((l) => {
        const teachingAssignments = l.teachingAssignments.map((ta) => ({
          ...ta,
          standardHours: calculateProjectHours(
            projectLecturerHoursMap.get(ta.project?.educationalSystemId || ''),
            ta.project?.teachingAssignmentCount || 1,
            ta.role,
          ),
        }));

        const totalStandardHours = teachingAssignments.reduce((sum, ta) => sum + ta.standardHours, 0);

        return { ...l, teachingAssignments, totalStandardHours: round2(totalStandardHours) };
      }),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // async saveContract(academicYearId: string, projectBatchId: string): Promise<void> {
  //   // 1. Kiểm tra xem kì học đó bị khoá chưa
  //   const projectBatch = await this.projectBatchRepo.findOne({
  //     where: { id: projectBatchId },
  //     relations: {
  //       academicYear: true,
  //     },
  //     select: {
  //       id: true,
  //       name: true,
  //       status: true,
  //       academicYearId: true,
  //       academicYear: {
  //         id: true,
  //         yearCode: true,
  //         status: true,
  //       },
  //     },
  //   });
  //
  //   if (!projectBatch || projectBatch.academicYearId !== academicYearId) {
  //     throw new BadRequestException('Kỳ học không tồn tại');
  //   }
  //
  //   if (projectBatch.status === EntityStatus.LOCKED || projectBatch.academicYear?.status === EntityStatus.LOCKED) {
  //     throw new BadRequestException('Hợp đồng của đợt đồ án này đã được lưu. Không thể chỉnh sửa!');
  //   }
  //
  //   const existProjects = await this.hasProjectsBelowApprovalLevel(projectBatchId, 2);
  //
  //   // Lần check này yêu cầu đào tạo duyệt toàn bộ rồi, vì các lớp giảng viên cơ hữu chỉ duyệt đến đào tạo còn tài chính không duyệt
  //   if (existProjects) {
  //     throw new BadRequestException('Các hợp đồng chưa được duyệt toàn bộ. Không thể lưu hợp đồng!');
  //   }
  //
  //   // 2. Lấy đủ thông tin cần thiết để lưu hợp đồng
  //   const service = new VisitingLecturerQueryService(this.dataSource);
  //   const { data: paginatedResults } = await service.queryWithProjects(
  //     {
  //       academicYearId: academicYearId,
  //       projectBatchId: projectBatchId,
  //     },
  //     {
  //       groupBy: 'educationalSystem',
  //       includeTotalHoursInYear: true,
  //       onlyOfficeApproved: true,
  //       includeDetailFields: true,
  //       includeStartEndDate: true,
  //     },
  //   );
  //
  //   // Lần check này để đảm bảo toàn bộ hợp đồng mời giảng đều được tài chính duyệt
  //   if (!paginatedResults || paginatedResults.length === 0) {
  //     throw new BadRequestException('Các hợp đồng chưa được duyệt toàn bộ. Không thể lưu hợp đồng!');
  //   }
  //
  //   // 3. Lưu hợp đồng
  //   const contractsToSave = paginatedResults.map((result) => {
  //     return this.contractRepo.create({
  //       fullName: result.fullName,
  //       code: result.code,
  //       academyCode: result.academyCode,
  //       gender: result.gender as Gender,
  //       citizenId: result.citizenId,
  //       citizenIdIssueDate: result.citizenIdIssueDate,
  //       citizenIdIssuePlace: result.citizenIdIssuePlace,
  //       citizenIdFront: result.citizenIdFront,
  //       citizenIdBack: result.citizenIdBack,
  //       citizenIdAddress: result.citizenIdAddress,
  //       currentAddress: result.currentAddress,
  //       salaryCoefficient: result.salaryCoefficient,
  //       position: result.position,
  //       bankAccount: result.bankAccount,
  //       type: ContractType.PROJECT,
  //       bankName: result.bankName,
  //       bankBranch: result.bankBranch,
  //       taxCode: result.taxCode || '',
  //       facultyDepartment: result.facultyDepartment.code,
  //       projectBatch: projectBatch.name,
  //       yearCode: projectBatch.academicYear?.yearCode || '',
  //       educationSystem: [
  //         result.educationalSystem?.educationLevels || '',
  //         result.educationalSystem?.tuitions || '',
  //         result.educationalSystem?.studentCategory || '',
  //       ].join('|'),
  //       academicCredential: result.academicCredential.name,
  //       lecturerInvitationMoney: result.educationalSystem?.money,
  //       standardHours: result.educationalSystem?.totalStandardHours || 0,
  //       gross: result.educationalSystem?.gross || 0,
  //       tax: result.educationalSystem?.tax || 0,
  //       net: result.educationalSystem?.net || 0,
  //       startDate: result.startDate || new Date(),
  //       endDate: result.endDate || new Date(),
  //       phone: result.phone,
  //       email: result.email,
  //     });
  //   });
  //
  //   await this.contractRepo.save(contractsToSave);
  //
  //   // TODO: Sinh và lưu hợp đồng lên MinIO nếu cần
  //
  //   // 4. Khoá đợt đồ án lại để không có sự tác động đến đợt đồ án đó nữa
  //   await this.projectBatchRepo.update({ id: projectBatchId }, { status: EntityStatus.LOCKED });
  // }
  //
  // private async hasProjectsBelowApprovalLevel(projectBatchId: string, minLevel: number): Promise<boolean> {
  //   const count = await this.projectRepo
  //     .createQueryBuilder('project')
  //     .leftJoin(
  //       ApprovalWorkflowInstanceEntity,
  //       'approvalInstance',
  //       'approvalInstance.resource_id = project.id AND approvalInstance.resource_type = :resourceType',
  //       { resourceType: ApprovalResourceType.Project },
  //     )
  //     .where('project.project_batch_id = :projectBatchId', { projectBatchId })
  //     .andWhere('(approvalInstance.id IS NULL OR approvalInstance.current_level < :minLevel)', { minLevel })
  //     .getCount();
  //
  //   return count > 0;
  // }
}
