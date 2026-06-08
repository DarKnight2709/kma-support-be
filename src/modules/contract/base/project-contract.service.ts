import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AcademicCredentialsEntity } from 'src/database/entities/academic-credentials.entity';
import { ApprovalWorkflowInstanceEntity } from 'src/database/entities/approval-workflow-instance.entity';
import { ContractEntity, ContractType } from 'src/database/entities/contract.entity';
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
  ConvertProjectToContractDto,
  ExpectedProjectContractDto,
  ProjectContractToApproveDto,
  VistingLecturerProjectStatisticsDto,
} from 'src/modules/contract/dtos/project-contract.dto';
import { SettingsHelperService } from 'src/modules/settings/settings-helper.service';
import {
  approvalWorkflowInstanceSelection,
  educationalSystemSelection,
  facultyDepartmentSelection,
} from 'src/shared/constants/relation-selection';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { EntityStatus } from 'src/shared/enums/entity-status';
import { selectFields } from 'src/shared/utils/select-fields';
import {
  buildMoneyLookupIndex,
  calculateProjectHours,
  calculateStartDateEndDate,
  calucateTax,
  findMoney,
} from 'src/shared/utils/standard-project-calculator';
import { round2 } from 'src/shared/utils/utils';
import { Brackets, DataSource, FindOptionsWhere, In, Not, Repository } from 'typeorm';

@Injectable()
export class ProjectContractService {
  constructor(
    private readonly dataSource: DataSource,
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

  // Lấy danh sách hợp đồng đồ án cho tài chính duyệt
  async getProjectContractToApprove(queryDto: ProjectContractToApproveDto) {
    const { visitingLecturerId, educationalSystemId, projectBatchId, facultyDepartmentId, page, limit } = queryDto;

    if (!projectBatchId) {
      throw new BadRequestException('Đợt đồ án không được để trống');
    }

    const projectBatch = await this.projectBatchRepo.findOne({
      where: { id: projectBatchId },
      select: { id: true, academicYearId: true },
    });

    if (!projectBatch) {
      throw new BadRequestException('Đợt đồ án không tồn tại');
    }

    const where: FindOptionsWhere<ContractEntity> = {
      type: ContractType.PROJECT,
      projectBatchId,
      ...(visitingLecturerId ? { visitingLecturerId } : {}),
      ...(educationalSystemId ? { educationalSystemId } : {}),
      ...(facultyDepartmentId ? { facultyDepartmentId } : {}),
    };

    const [contracts, total] = await this.contractRepo.findAndCount({
      where,
      select: {
        id: true,
        lecturer: true,
        lecturerInvitationMoney: true,
        visitingLecturerId: true,
        educationalSystemId: true,
        facultyDepartmentId: true,
        projectBatchId: true,
        standardHours: true,
        gross: true,
        tax: true,
        net: true,
        startDate: true,
        endDate: true,
        contractNumber: true,
        liquidationNumber: true,
        isSaved: true,
        notes: true,
        approvalWorkflowInstance: approvalWorkflowInstanceSelection,
        educationalSystem: educationalSystemSelection,
        facultyDepartment: facultyDepartmentSelection,
        createdAt: true,
      },
      relations: {
        approvalWorkflowInstance: true,
        educationalSystem: true,
        facultyDepartment: true,
      },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    const visitingLecturerIds = contracts.map((c) => c.visitingLecturerId);

    const lecturers = await this.visitingLecturerRepo.find({
      where: {
        id: In(visitingLecturerIds),
      },
      select: {
        id: true,
        approvalWorkflowInstance: approvalWorkflowInstanceSelection,
      },
      relations: {
        approvalWorkflowInstance: true,
      },
    });

    const lecturerApprovalMap = lecturers.reduce((map, lecturer) => {
      map.set(lecturer.id, lecturer.approvalWorkflowInstance || null);
      return map;
    }, new Map<string, ApprovalWorkflowInstanceEntity | null>());

    const yearlyContracts = await this.contractRepo.find({
      where: {
        type: ContractType.PROJECT,
        academicYearId: projectBatch.academicYearId,
        projectBatchId: Not(projectBatchId),
      },
      select: {
        visitingLecturerId: true,
        educationalSystemId: true,
        standardHours: true,
      },
    });

    const yearlyHoursMap = yearlyContracts.reduce((map, contract) => {
      const key = `${contract.visitingLecturerId}:${contract.educationalSystemId}`;
      map.set(key, (map.get(key) ?? 0) + Number(contract.standardHours || 0));
      return map;
    }, new Map<string, number>());

    const data = contracts.map((contract) => {
      const contractKey = `${contract.visitingLecturerId}:${contract.educationalSystemId}`;
      const lecturer = contract.lecturer;

      return {
        id: contractKey,
        fullName: lecturer.fullName,
        gender: lecturer.gender,
        code: lecturer.code,
        salaryCoefficient: lecturer.salaryCoefficient,
        academicCredentialId: lecturer.academicCredentialId,
        subjectId: lecturer.subjectId,
        professionalRankId: lecturer.professionalRankId,
        academicCredential: lecturer.academicCredential,
        professionalRank: lecturer.professionalRank,
        contractId: contract.id,
        visitingLecturerId: contract.visitingLecturerId,
        educationalSystemId: contract.educationalSystemId,
        facultyDepartmentId: contract.facultyDepartmentId,
        projectBatchId: contract.projectBatchId,
        educationalSystem: contract.educationalSystem,
        facultyDepartment: contract.facultyDepartment,
        lecturerInvitationMoney: contract.lecturerInvitationMoney,
        approvalWorkflowInstance: contract.approvalWorkflowInstance ?? null,
        lecturerApprovalWorkflowInstance: lecturerApprovalMap.get(contract.visitingLecturerId) ?? null,
        startDate: contract.startDate,
        endDate: contract.endDate,
        notes: contract.notes,
        totalStandardHours: Number(contract.standardHours || 0),
        totalStandardHoursInYear: round2((yearlyHoursMap.get(contractKey) ?? 0) + Number(contract.standardHours || 0)),
        gross: contract.gross,
        tax: contract.tax,
        net: contract.net,
        contractNumber: contract.contractNumber,
        liquidationNumber: contract.liquidationNumber,
        isSaved: contract.isSaved,
      };
    });

    return {
      data,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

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
        ...selectFields<ApprovalWorkflowInstanceEntity>('awi', [
          'id',
          'approvalStatus',
          'currentLevel',
          'resourceType',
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
      .leftJoin('vl.approvalWorkflowInstance', 'awi')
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

    const projectBatch = await this.projectBatchRepo.findOne({
      where: { id: projectBatchId },
    });

    if (!projectBatch) {
      throw new BadRequestException('Đợt đồ án không tồn tại');
    }

    const [projectLecturerHours, taxSetting, contracts] = await Promise.all([
      this.projectLecturerHoursRepository.findOneBy({ educationalSystemId }),
      this.settingHelperService.getTaxSetting(),
      this.contractRepo.find({
        where: {
          academicYearId: projectBatch.academicYearId,
          projectBatchId: Not(projectBatchId),
        },
      }),
    ]);

    const contractsMap = contracts.reduce((map, contract) => {
      map.set(contract.lecturer.id, contract);
      return map;
    }, new Map<string, ContractEntity>());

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

          return sum + Number(standardHours);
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

          return sum + Number(lectureInvitationMoney.money) * Number(standardHours);
        }, 0);

        const { tax, net } = calucateTax(gross, taxSetting);

        return {
          ...l,
          startDate,
          endDate,
          teachingAssignments: undefined,
          totalStandardHours: round2(totalStandardHours),
          totalStandardHoursInYear: round2(Number(contractsMap.get(l.id)?.standardHours || 0) + totalStandardHours),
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

  // Chuyển từ đồ án sang hợp đồng để tài chính duyệt
  async convertProjectToContract(convertDto: ConvertProjectToContractDto): Promise<void> {
    const { projectBatchId } = convertDto;
    const projectBatch = await this.projectBatchRepo.findOne({
      where: { id: projectBatchId },
      relations: { academicYear: true },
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

    if (!projectBatch) {
      throw new BadRequestException('Đợt đồ án không tồn tại');
    }

    if (projectBatch.status === EntityStatus.LOCKED || projectBatch.academicYear?.status === EntityStatus.LOCKED) {
      throw new BadRequestException('Đợt đồ án hoặc năm học đã bị khóa. Không thể chuyển sang hợp đồng!');
    }

    const existedContracts = await this.contractRepo.count({
      where: { type: ContractType.PROJECT, projectBatchId },
    });

    if (existedContracts > 0) {
      throw new BadRequestException('Đợt đồ án này đã được chuyển sang hợp đồng!');
    }

    const qb = this.visitingLecturerRepo
      .createQueryBuilder('vl')
      .select([
        ...selectFields<VisitingLecturerEntity>('vl', [
          'id',
          'fullName',
          'code',
          'gender',
          'position',
          'taxCode',
          'phone',
          'email',
          'workPlace',
          'salaryCoefficient',
          'areTeaching',
          'bankName',
          'bankAccount',
          'bankBranch',
          'citizenId',
          'citizenIdIssueDate',
          'citizenIdIssuePlace',
          'citizenIdFront',
          'citizenIdBack',
          'citizenIdAddress',
          'currentAddress',
          'academicCredentialId',
          'facultyDepartmentId',
          'professionalRankId',
        ]),
        ...selectFields<FacultyDepartmentEntity>('fd', ['id', 'name', 'code']),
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
          'workUnit',
          'decisionNumber',
          'startDate',
          'endDate',
          'notes',
          'educationalSystemId',
          'projectBatchId',
          'facultyDepartmentId',
        ]),
        ...selectFields<EducationalSystemEntity>('es', ['id', 'educationLevels', 'tuitions', 'studentCategory']),
        ...selectFields<ProjectBatchEntity>('projectBatch', ['id', 'name', 'academicYearId']),
        ...selectFields<FacultyDepartmentEntity>('fdprj', ['id', 'name', 'code']),
        ...selectFields<ApprovalWorkflowInstanceEntity>('awi', [
          'id',
          'currentLevel',
          'approvalStatus',
          'resourceType',
        ]),
      ])
      .innerJoin('vl.teachingAssignments', 'ta')
      .innerJoin('ta.project', 'prj', 'prj.projectBatchId = :projectBatchId AND prj.isPublished = :isPublished', {
        projectBatchId,
        isPublished: true,
      })
      .loadRelationCountAndMap('prj.teachingAssignmentCount', 'prj.teachingAssignments')
      .leftJoin('prj.educationalSystem', 'es')
      .leftJoin('prj.projectBatch', 'projectBatch')
      .leftJoin('prj.facultyDepartment', 'fdprj')
      .leftJoin('prj.approvalWorkflowInstance', 'awi')
      .leftJoin('vl.facultyDepartment', 'fd')
      .leftJoin('vl.academicCredential', 'ac')
      .leftJoin('vl.professionalRank', 'pr')
      .leftJoin('vl.subject', 'sub')
      .distinct(true);

    const visitingLecturers = await qb.getMany();

    if (visitingLecturers.length === 0) {
      throw new BadRequestException('Không có hợp đồng đồ án dự kiến để chuyển sang hợp đồng!');
    }

    const [projectLecturerHours, taxSetting] = await Promise.all([
      this.projectLecturerHoursRepository.find(),
      this.settingHelperService.getTaxSetting(),
    ]);
    const projectLecturerHoursMap = projectLecturerHours.reduce((map, item) => {
      map.set(item.educationalSystemId, item);
      return map;
    }, new Map<string, ProjectLecturerHoursEntity>());

    type QueryFilterLectureInvitationMoneyType = {
      educationalSystemId: string;
      academicCredentialId: string;
    };

    const queryFilterLectureInvitationMoney = Array.from(
      visitingLecturers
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

    const contractsToInsert = visitingLecturers.flatMap((lecturer) => {
      const assignmentsByEducationalSystem = lecturer.teachingAssignments.reduce((map, assignment) => {
        const educationalSystemId = assignment.project?.educationalSystemId;

        if (!educationalSystemId) {
          return map;
        }

        const assignments = map.get(educationalSystemId) ?? [];
        assignments.push(assignment);
        map.set(educationalSystemId, assignments);
        return map;
      }, new Map<string, TeachingAssignmentsEntity[]>());

      return Array.from(assignmentsByEducationalSystem.entries()).map(([educationalSystemId, assignments]) => {
        const { startDate, endDate } = calculateStartDateEndDate(assignments, {
          addDayToEndDate: true,
          isProject: true,
        });

        const lecturerInvitationMoney = findMoney(
          lecturerInvitationMoneysMap,
          educationalSystemId,
          lecturer.academicCredentialId,
          lecturer.salaryCoefficient,
          lecturer.professionalRankId,
        );

        const snapshotAssignments = assignments.map((assignment) => {
          if (!assignment.project?.approvalWorkflowInstance?.fullyApproved) {
            throw new BadRequestException(
              'Yêu cầu toàn bộ đồ án trong đợt phải được đào tạo duyệt hết mới được chuyển sang hợp đồng',
            );
          }

          const standardHours = calculateProjectHours(
            projectLecturerHoursMap.get(educationalSystemId),
            assignment.project?.teachingAssignmentCount,
            assignment.role,
          );

          return {
            ...assignment,
            standardHours,
          };
        });
        const standardHours = round2(
          snapshotAssignments.reduce((sum, assignment) => sum + assignment.standardHours, 0),
        );

        const gross = round2(lecturerInvitationMoney.money * standardHours);
        const { tax, net } = calucateTax(gross, taxSetting);

        return this.contractRepo.create({
          type: ContractType.PROJECT,
          lecturer: {
            ...lecturer,
            teachingAssignments: snapshotAssignments,
          },
          visitingLecturerId: lecturer.id,
          educationalSystemId,
          projectBatchId,
          academicYearId: projectBatch.academicYearId,
          facultyDepartmentId: lecturer.facultyDepartmentId,
          lecturerInvitationMoney: lecturerInvitationMoney.moneyLookup,
          standardHours,
          gross,
          tax,
          net,
          startDate: startDate || new Date(),
          endDate: endDate || new Date(),
        });
      });
    });

    if (contractsToInsert.length === 0) {
      throw new BadRequestException('Không có hợp đồng đồ án dự kiến để chuyển sang hợp đồng!');
    }

    await this.dataSource.transaction(async (manager) => {
      await manager.getRepository(ContractEntity).insert(contractsToInsert);
      await manager.getRepository(ProjectBatchEntity).update({ id: projectBatchId }, { status: EntityStatus.LOCKED });
    });
  }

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
        ...selectFields<ApprovalWorkflowInstanceEntity>('awi', [
          'id',
          'approvalStatus',
          'currentLevel',
          'resourceType',
        ]),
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
      .leftJoin('vl.approvalWorkflowInstance', 'awi')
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

    const yearlyContracts = projectBatchId
      ? await this.contractRepo.find({
          where: {
            type: ContractType.PROJECT,
            academicYearId: queryDto.academicYearId,
            projectBatchId: Not(projectBatchId),
          },
          select: {
            visitingLecturerId: true,
            educationalSystemId: true,
            standardHours: true,
          },
        })
      : [];

    const yearlyHoursMap = yearlyContracts.reduce((map, contract) => {
      const key = `${contract.visitingLecturerId}:${contract.educationalSystemId}`;
      map.set(key, (map.get(key) ?? 0) + Number(contract.standardHours || 0));
      return map;
    }, new Map<string, number>());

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
        const educationalSystemIds = new Set(
          teachingAssignments.map((ta) => ta.project?.educationalSystemId).filter((id): id is string => Boolean(id)),
        );
        const previousStandardHoursInYear = Array.from(educationalSystemIds).reduce(
          (sum, id) => sum + (yearlyHoursMap.get(`${l.id}:${id}`) ?? 0),
          0,
        );

        return {
          ...l,
          teachingAssignments,
          totalStandardHours: round2(totalStandardHours),
          totalStandardHoursInYear: round2(previousStandardHoursInYear + totalStandardHours),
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
}
