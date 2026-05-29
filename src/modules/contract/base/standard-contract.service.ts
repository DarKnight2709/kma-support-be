import { BadRequestException, ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AcademicCredentialsEntity } from 'src/database/entities/academic-credentials.entity';
import { ApprovalWorkflowInstanceEntity } from 'src/database/entities/approval-workflow-instance.entity';
import { ContractEntity, ContractType } from 'src/database/entities/contract.entity';
import { CourseEntity } from 'src/database/entities/course.entity';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { LectureInvitationMoneyEntity } from 'src/database/entities/lecture-invitation-money.entity';
import { ProfessionalRankEntity } from 'src/database/entities/professional-rank.entity';
import { SemesterEntity } from 'src/database/entities/semester.entity';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { SubjectEntity } from 'src/database/entities/subject.entity';
import { TeachingAssignmentsEntity } from 'src/database/entities/teaching-assignments.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import {
  ExpectedStandardContractDto,
  StandardContractToApproveDto,
  VistingLecturerClassStatisticsDto,
} from 'src/modules/contract/dtos/standard-contract.dto';
import { SettingsHelperService } from 'src/modules/settings/settings-helper.service';
import { ApprovalResourceType } from 'src/shared/approval/approval-workflow.types';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { EntityStatus } from 'src/shared/enums/entity-status';
import { Gender } from 'src/shared/enums/gender.enum';
import { VisitingLecturerQueryService } from 'src/shared/queries/visiting-lecturer-query';
import { extractSemesterIds } from 'src/shared/utils/extractSemesterIds';
import { selectFields } from 'src/shared/utils/select-fields';
import {
  buildMoneyLookupIndex,
  calculateStandardHours,
  calculateStartDateEndDate,
  calucateTax,
  findMoney,
} from 'src/shared/utils/standard-project-calculator';
import { Brackets, DataSource, Repository } from 'typeorm';

@Injectable()
export class StandardContractService {
  private readonly logger = new Logger(StandardContractService.name);

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(StandardEntity)
    private readonly standardRepo: Repository<StandardEntity>,
    @InjectRepository(SemesterEntity)
    private readonly semesterRepo: Repository<SemesterEntity>,
    @InjectRepository(ContractEntity)
    private readonly contractRepo: Repository<ContractEntity>,
    @InjectRepository(VisitingLecturerEntity)
    private readonly visitingLecturerRepo: Repository<VisitingLecturerEntity>,
    @InjectRepository(LectureInvitationMoneyEntity)
    private readonly lecturerInvitationMoneyRepo: Repository<LectureInvitationMoneyEntity>,
    private readonly settingHelperService: SettingsHelperService,
  ) {}

  // Lấy danh sách hợp đồng cho tài chính duyệt
  async getContractToApproveRefactored(queryDto: StandardContractToApproveDto) {
    try {
      const { page, limit, search, ...filters } = queryDto;

      const existStandards = await this.hasStandardsBelowApprovalLevel([], 2);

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
  async getExpectedStandardContract(
    queryDto: ExpectedStandardContractDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    if (queryDto.facultyDepartmentId && !isAdmin && !permission.scope.includes(queryDto.facultyDepartmentId)) {
      throw new ForbiddenException('Bạn không có quyền thực hiện hành động này');
    }

    const { visitingLecturerId, educationalSystemId, semesterId, facultyDepartmentId, search, page, limit } = queryDto;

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
        ...selectFields<TeachingAssignmentsEntity>('ta', ['id', 'role', 'standardId']),
        ...selectFields<StandardEntity>('std', [
          'id',
          'className',
          'standardHours',
          'startDate',
          'endDate',
          'educationalSystemId',
        ]),
      ])
      // JOIN để lọc chỉ lấy giảng viên có ít nhất 1 phân công
      .innerJoin('vl.teachingAssignments', 'ta')
      // JOIN vào standard để lọc theo semesterId và educationalSystemId
      .innerJoin(
        'ta.standard',
        'std',
        'std.semesterId = :semesterId AND std.educationalSystemId = :educationalSystemId AND std.isOfficial = :isOfficial',
        { semesterId, educationalSystemId, isOfficial: true },
      )
      .loadRelationCountAndMap('std.teachingAssignmentCount', 'std.teachingAssignments')
      .leftJoin('vl.academicCredential', 'ac')
      .leftJoin('vl.professionalRank', 'pr')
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

    const standardHoursRatio = await this.settingHelperService.getStandardHoursRatio();
    const taxSetting = await this.settingHelperService.getTaxSetting();

    type QueryFilterLectureInvitationMoneyType = {
      educationalSystemId: string;
      academicCredentialId: string;
    };

    const queryFilterLectureInvitationMoney = Array.from(
      data
        .flatMap((lecturer) =>
          lecturer.teachingAssignments.flatMap((teachingAssignment) => {
            if (!teachingAssignment.standard?.educationalSystemId) {
              return [];
            }

            return [
              {
                educationalSystemId: teachingAssignment.standard.educationalSystemId,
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
        const { startDate, endDate } = calculateStartDateEndDate(l.teachingAssignments, { addDayToEndDate: true });

        const totalStandardHours = l.teachingAssignments.reduce((sum, ta) => {
          const standardHours = calculateStandardHours(
            ta.standard?.standardHours,
            standardHoursRatio,
            ta.standard?.teachingAssignmentCount,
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

          const standardHours = calculateStandardHours(
            ta.standard?.standardHours,
            standardHoursRatio,
            ta.standard?.teachingAssignmentCount,
            ta.role,
          );

          return sum + lectureInvitationMoney * standardHours;
        }, 0);

        const { tax, net } = calucateTax(gross, taxSetting);

        return {
          ...l,
          startDate,
          endDate,
          totalStandardHours,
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

  // Thống kê lớp mời theo giảng viên mời
  async getVisitingLecturerClassStatistics(queryDto: VistingLecturerClassStatisticsDto) {
    const { visitingLecturerId, educationalSystemId, semesterId, facultyDepartmentId, page, limit } = queryDto;

    const semesterIds = semesterId
      ? [semesterId]
      : await this.semesterRepo
          .find({ where: { academicYearId: queryDto.academicYearId } })
          .then((semesters) => semesters.map((s) => s.id));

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
        ...selectFields<FacultyDepartmentEntity>('fdstd', ['id', 'name', 'code']),
        ...selectFields<AcademicCredentialsEntity>('ac', ['id', 'name']),
        ...selectFields<ProfessionalRankEntity>('pr', ['id', 'name']),
        ...selectFields<SubjectEntity>('sub', ['id', 'name', 'code']),
        ...selectFields<TeachingAssignmentsEntity>('ta', ['id', 'role', 'standardId']),
        ...selectFields<StandardEntity>('std', [
          'id',
          'className',
          'standardHours',
          'startDate',
          'endDate',
          'educationalSystemId',
          'courseId',
          'semesterId',
          'facultyDepartmentId',
        ]),
        ...selectFields<EducationalSystemEntity>('es', ['id', 'educationLevels', 'tuitions', 'studentCategory']),
        ...selectFields<CourseEntity>('crs', ['id', 'credits', 'courseCode', 'courseName']),
        ...selectFields<SemesterEntity>('semester', ['id', 'name', 'status']),
      ])
      // JOIN để lọc chỉ lấy giảng viên có ít nhất 1 phân công
      .innerJoin('vl.teachingAssignments', 'ta')
      // JOIN vào standard để lọc theo semesterId và educationalSystemId
      .innerJoin(
        'ta.standard',
        'std',
        `std.semesterId IN (:...semesterIds) ${educationalSystemId ? ` AND std.educationalSystemId = :educationalSystemId` : ''} AND std.isOfficial = :isOfficial`,
        {
          semesterIds,
          educationalSystemId,
          isOfficial: true,
        },
      )
      .loadRelationCountAndMap('std.teachingAssignmentCount', 'std.teachingAssignments')
      .leftJoin('std.educationalSystem', 'es')
      .leftJoin('std.course', 'crs')
      .leftJoin('std.semester', 'semester')
      .leftJoin('std.facultyDepartment', 'fdstd')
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

    const standardHoursRatio = await this.settingHelperService.getStandardHoursRatio();

    return {
      data: data.map((l) => {
        const teachingAssignments = l.teachingAssignments.map((ta) => ({
          ...ta,
          standardHours: calculateStandardHours(
            ta.standard?.standardHours,
            standardHoursRatio,
            ta.standard?.teachingAssignmentCount,
            ta.role,
          ),
        }));

        const totalStandardHours = teachingAssignments.reduce((sum, ta) => sum + ta.standardHours, 0);

        return { ...l, teachingAssignments, totalStandardHours };
      }),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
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
