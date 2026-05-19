import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { RequestToChangeLecturerInfoInStandardEntity } from 'src/database/entities/request-to-change-lecturer-info-in-standard.entity';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { UserEntity } from 'src/database/entities/user.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { BatchApprovalTransitionDto } from 'src/shared/dto/approval-workflow-transition.dto';
import { BatchUpdateNotesDto } from 'src/shared/dto/batch-update-notes.dto';
import { normalizeLecturerName } from 'src/shared/utils/utils';
import {
  DataSource,
  Equal,
  FindOperator,
  FindOptionsWhere,
  ILike,
  In,
  IsNull,
  LessThan,
  LessThanOrEqual,
  MoreThanOrEqual,
  QueryFailedError,
  Repository,
} from 'typeorm';
import { ApprovalStatus } from 'src/shared/enums/approval-status';
import {
  CreateRequestToChangeLecturerInfoInStandardDto,
  QueryRequestToChangeLecturerInfoInStandardDto,
} from './request-to-change-lecturer-info-in-standard.dto';
import { AssignLecturerService, AssignLecturersResult } from 'src/shared/services/assign-lecturer.service';
import { ApprovalWorkflowService } from 'src/shared/services/approval-workflow.service';
import { ApprovalResourceType, ApprovalStepCode } from 'src/shared/approval/approval-workflow.types';

@Injectable()
export class RequestToChangeLecturerInfoInStandardService {
  private readonly logger = new Logger(RequestToChangeLecturerInfoInStandardService.name);

  constructor(
    @InjectRepository(RequestToChangeLecturerInfoInStandardEntity)
    private readonly requestRepository: Repository<RequestToChangeLecturerInfoInStandardEntity>,
    @InjectRepository(StandardEntity)
    private readonly standardRepository: Repository<StandardEntity>,
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
    @InjectRepository(VisitingLecturerEntity)
    private readonly visitingLecturerRepository: Repository<VisitingLecturerEntity>,
    private readonly dataSource: DataSource,
    private readonly assignLecturerService: AssignLecturerService,
    private readonly approvalWorkflowService: ApprovalWorkflowService,
  ) {}

  async create(createDto: CreateRequestToChangeLecturerInfoInStandardDto) {
    const standardIds = new Set(createDto.data.map((item) => item.standardId));
    const standards = await this.standardRepository.find({
      where: { id: In([...standardIds]) },
      select: {
        id: true,
        lecturerName: true,
        className: true,
        notes: true,
      },
    });

    if (standards.length !== standardIds.size) {
      throw new NotFoundException('Không tìm thấy quy chuẩn nào');
    }

    const existingRequest = await this.requestRepository.exists({
      where: {
        standardId: In([...standardIds]),
        isPublished: false,
      },
    });

    if (existingRequest) {
      throw new ConflictException(
        'Yêu cầu thay đổi thông tin giảng viên đã tồn tại vui lòng xoá bản ghi cũ để tạo mới',
      );
    }

    try {
      const requests = createDto.data.map((item) => {
        const standard = standards.find((s) => s.id === item.standardId);

        if (!standard) {
          throw new NotFoundException(`Không tìm thấy quy chuẩn`);
        }

        if (standard?.lecturerName?.toLowerCase().trim() === item.newLecturerName.toLowerCase().trim()) {
          throw new BadRequestException(
            `Tên giảng viên mới ${item.newLecturerName} đã tồn tại trong quy chuẩn ${standard?.className}`,
          );
        }

        return this.requestRepository.create({
          ...item,
          oldLecturerName: standard?.lecturerName || '',
          notes: item?.notes || '',
        });
      });

      return await this.requestRepository.save(requests);
    } catch (error) {
      if (error instanceof NotFoundException || error instanceof BadRequestException) {
        throw error;
      }
      this.logger.error('Lỗi tạo yêu cầu thay đổi thông tin giảng viên', error);
      if (error instanceof QueryFailedError) {
        throw new ConflictException(
          'Yêu cầu thay đổi thông tin giảng viên đã tồn tại vui lòng xoá bản ghi cũ để tạo mới',
        );
      }
      throw new BadRequestException('Không thể tạo yêu cầu thay đổi thông tin giảng viên');
    }
  }

  async findAll(queryDto: QueryRequestToChangeLecturerInfoInStandardDto) {
    try {
      const { page, limit, search, trainingApproved, facultyApproved, officeApproved, isPublished } = queryDto;
      const skip = (page - 1) * limit;

      let approvalLevel: number | undefined = undefined;
      let approvalMatched: boolean | undefined = undefined;

      if (facultyApproved !== undefined) {
        approvalLevel = 1;
        approvalMatched = facultyApproved;
      }
      if (trainingApproved !== undefined) {
        approvalLevel = 2;
        approvalMatched = trainingApproved;
      }
      if (officeApproved !== undefined) {
        approvalLevel = 3;
        approvalMatched = officeApproved;
      }

      const whereConditions: FindOptionsWhere<RequestToChangeLecturerInfoInStandardEntity> = {
        isPublished: isPublished !== undefined ? isPublished : undefined,
      };
      const approvalWhere =
        approvalLevel === undefined
          ? [whereConditions]
          : approvalMatched
            ? [
                {
                  ...whereConditions,
                  approvalWorkflowInstance: { currentLevel: MoreThanOrEqual(approvalLevel) },
                },
              ]
            : [
                { ...whereConditions, approvalWorkflowInstance: { id: IsNull() } },
                { ...whereConditions, approvalWorkflowInstance: { currentLevel: LessThan(approvalLevel) } },
              ];

      const [data, total] = await this.requestRepository.findAndCount({
        where: approvalWhere.map((condition) => ({
          ...condition,
          newLecturerName: search ? ILike(`%${search}%`) : undefined,
        })),
        skip,
        take: limit,
        order: {
          oldLecturerName: 'ASC',
        },
        relations: {
          approvalWorkflowInstance: true,
          standard: {
            course: true,
            academicYear: true,
            facultyDepartment: true,
          },
        },
        select: {
          id: true,
          newLecturerName: true,
          oldLecturerName: true,
          notes: true,
          isPublished: true,
          createdAt: true,
          updatedAt: true,
          approvalWorkflowInstance: {
            id: true,
            resourceType: true,
            currentLevel: true,
            approvalStatus: true,
            status: true,
          },
          standard: {
            id: true,
            className: true,
            semester: true,
            lecturerName: true,
            course: true,
            academicYear: {
              id: true,
              yearCode: true,
            },
            facultyDepartment: {
              id: true,
              name: true,
              code: true,
            },
          },
        },
      });

      return {
        data,
        meta: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      };
    } catch (error) {
      this.logger.error('Lỗi lấy danh sách yêu cầu thay đổi thông tin giảng viên', error);
      throw new BadRequestException('Không thể lấy danh sách yêu cầu thay đổi thông tin giảng viên');
    }
  }

  async findOne(id: string) {
    const request = await this.requestRepository.findOne({
      where: { id },
      relations: {
        standard: {
          course: true,
          academicYear: true,
          facultyDepartment: true,
        },
      },
    });

    if (!request) {
      throw new NotFoundException('Không tìm thấy yêu cầu thay đổi thông tin giảng viên');
    }

    return request;
  }

  async batchUpdateNotes(dto: BatchUpdateNotesDto): Promise<RequestToChangeLecturerInfoInStandardEntity[]> {
    const ids = dto.data.map((item) => item.id);
    const requests = await this.requestRepository.find({
      where: { id: In(ids) },
      select: {
        id: true,
        notes: true,
      },
    });

    if (requests.length !== ids.length) {
      throw new BadRequestException('Danh sách ID yêu cầu thay đổi thông tin giảng viên không hợp lệ');
    }

    const notesById = new Map(dto.data.map((item) => [item.id, item.notes ?? '']));
    for (const request of requests) {
      request.notes = notesById.get(request.id) ?? '';
    }

    return await this.requestRepository.save(requests);
  }

  async hardRemove(id: string) {
    const request = await this.findOne(id);

    if (request.isPublished) {
      throw new BadRequestException('Không thể xóa vĩnh viễn yêu cầu đã được ban hành');
    }
    try {
      await this.requestRepository.remove(request);

      return { id };
    } catch (error) {
      this.logger.error('Lỗi xóa vĩnh viễn yêu cầu thay đổi thông tin giảng viên', error);
      throw new BadRequestException('Không thể xóa vĩnh viễn yêu cầu thay đổi thông tin giảng viên');
    }
  }

  // === APPROVAL WORKFLOW METHODS ===

  // Khoa chỉ có thể duyệt khi quy chuẩn chưa được duyệt
  async batchFacultyApprove(dto: BatchApprovalTransitionDto, permission: CurrentPermissionType, isAdmin: boolean) {
    await this.dataSource.transaction(async (manager) => {
      await this.approvalWorkflowService.batchTransition(manager, {
        resourceType: ApprovalResourceType.RequestChangeLecturerInStandard,
        stepCode: ApprovalStepCode.Faculty,
        items: dto.items,
        entityTarget: RequestToChangeLecturerInfoInStandardEntity,
        where: {
          isPublished: false,
        },
        select: {
          id: true,
          isPublished: true,
          standard: {
            id: true,
            className: true,
            facultyDepartmentId: true,
          },
        },
        relations: {
          standard: true,
        },
        emptyMessage: 'Không tìm thấy yêu cầu nào',
        invalidMessage: 'Danh sách ID yêu cầu không hợp lệ',
        validateEntities: (requests) => {
          for (const request of requests) {
            if (
              !isAdmin &&
              request?.standard?.facultyDepartmentId &&
              !permission.scope.includes(request.standard.facultyDepartmentId)
            ) {
              throw new ForbiddenException(`Không có quyền truy cập yêu cầu: ${request.id}`);
            }
          }
        },
        beforeSave: (request, item, isApprove) => {
          request.notes = isApprove ? '' : item.notes || request.notes;
        },
      });
    });
  }

  // Đào tạo có thể duyệt đào tạo khi khoa đã duyệt trước đó, và có thể bỏ duyệt của khoa
  async batchTrainingApprove(dto: BatchApprovalTransitionDto, permission: CurrentPermissionType, isAdmin: boolean) {
    await this.dataSource.transaction(async (manager) => {
      await this.approvalWorkflowService.batchTransition(manager, {
        resourceType: ApprovalResourceType.RequestChangeLecturerInStandard,
        stepCode: ApprovalStepCode.Training,
        items: dto.items,
        entityTarget: RequestToChangeLecturerInfoInStandardEntity,
        where: {
          isPublished: false,
        },
        select: {
          id: true,
          isPublished: true,
          notes: true,
          standard: {
            id: true,
            className: true,
            facultyDepartmentId: true,
          },
        },
        relations: {
          standard: true,
        },
        emptyMessage: 'Không tìm thấy yêu cầu nào',
        invalidMessage: 'Danh sách ID yêu cầu không hợp lệ',
        validateEntities: (requests) => {
          for (const request of requests) {
            if (
              !isAdmin &&
              request?.standard?.facultyDepartmentId &&
              !permission.scope.includes(request.standard.facultyDepartmentId)
            ) {
              throw new ForbiddenException(`Không có quyền truy cập yêu cầu: ${request.id}`);
            }
          }
        },
        beforeSave: (request, item, isApprove) => {
          request.notes = isApprove ? '' : item.notes || request.notes;
        },
      });
    });
  }

  // Văn phòng có thể bỏ duyệt đào tạo khi đào tạo đã duyệt trước đó
  async batchOfficeApprove(dto: BatchApprovalTransitionDto, permission: CurrentPermissionType, isAdmin: boolean) {
    await this.dataSource.transaction(async (manager) => {
      await this.approvalWorkflowService.batchTransition(manager, {
        resourceType: ApprovalResourceType.RequestChangeLecturerInStandard,
        stepCode: ApprovalStepCode.Office,
        items: dto.items,
        entityTarget: RequestToChangeLecturerInfoInStandardEntity,
        where: {
          isPublished: false,
        },
        select: {
          id: true,
          isPublished: true,
          notes: true,
          standard: {
            id: true,
            className: true,
            facultyDepartmentId: true,
          },
        },
        relations: {
          standard: true,
        },
        emptyMessage: 'Không tìm thấy yêu cầu nào',
        invalidMessage: 'Danh sách ID yêu cầu không hợp lệ',
        validateEntities: (requests) => {
          for (const request of requests) {
            if (
              !isAdmin &&
              request?.standard?.facultyDepartmentId &&
              !permission.scope.includes(request.standard.facultyDepartmentId)
            ) {
              throw new ForbiddenException(`Không có quyền truy cập yêu cầu: ${request.id}`);
            }
          }
        },
        beforeSave: (request, item, isApprove) => {
          request.notes = isApprove ? '' : item.notes || request.notes;
        },
      });
    });
  }

  // === PUBLISH FUNCTIONALITY ===

  async publish() {
    const queryRunner = this.standardRepository.manager.connection.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // Lấy tất cả các yêu cầu đã được bộ giáo dục duyệt và chưa ban hành
      const approvedRequests = await this.requestRepository.find({
        where: {
          approvalWorkflowInstance: { currentLevel: MoreThanOrEqual(3) },
          isPublished: false,
        },
        relations: {
          approvalWorkflowInstance: true,
          standard: {
            educationalSystem: true,
          },
        },
      });

      if (approvedRequests.length === 0) {
        await queryRunner.rollbackTransaction();
        await queryRunner.release();
        return {
          message: 'Không có yêu cầu nào cần ban hành',
          publishedCount: 0,
        };
      }

      this.logger.log(`Bắt đầu ban hành ${approvedRequests.length || 0} yêu cầu`);

      // Load tất cả users và visiting lecturers để tạo maps cho việc lookup nhanh
      const [users, visitingLecturers] = await Promise.all([
        this.userRepository.find({
          select: { id: true, fullName: true },
          withDeleted: false,
        }),
        this.visitingLecturerRepository.find({
          select: { id: true, fullName: true },
          withDeleted: false,
        }),
      ]);

      // Tạo maps với key là normalized name để lookup nhanh
      const userMap = new Map<string, UserEntity>();
      const visitingLecturerMap = new Map<string, VisitingLecturerEntity>();

      for (const user of users) {
        const normalizedName = normalizeLecturerName(user.fullName);
        if (normalizedName) {
          userMap.set(normalizedName, user);
        }
      }

      for (const vl of visitingLecturers) {
        const normalizedName = normalizeLecturerName(vl.fullName);
        if (normalizedName) {
          visitingLecturerMap.set(normalizedName, vl);
        }
      }

      // Chuẩn bị dữ liệu cho batch update
      const standardUpdates: {
        id: string;
        newLecturerName: string;
        lecturerAssignment: AssignLecturersResult;
      }[] = [];
      const requestIds: string[] = [];

      const lecturerData = await this.assignLecturerService.assign(
        approvedRequests.map((item) => ({
          lecturerName: item.newLecturerName,
          educationalSystem: item.standard.educationalSystem || undefined,
        })),
      );

      for (const request of approvedRequests) {
        if (!request.standard) {
          this.logger.warn(`Request ${request.id} không có thông tin standard`);
          continue;
        }

        // Parse lecturerName mới và gán ID giảng viên
        const lecturerAssignment = lecturerData.get(request.newLecturerName)!;

        // Chuẩn bị update cho standard
        standardUpdates.push({
          id: request.standardId,
          newLecturerName: request.newLecturerName,
          lecturerAssignment,
        });

        requestIds.push(request.id);
      }

      // Batch update standards với cả lecturer assignment
      if (standardUpdates.length > 0) {
        for (const update of standardUpdates) {
          const { firstLecturer, secondLecturer, firstVisitingLecturer, secondVisitingLecturer } =
            update.lecturerAssignment;

          await queryRunner.query(
            `
            UPDATE tbl_standards 
            SET lecturer_name = $1,
                updated_at = NOW()
            WHERE id = $2
          `,
            [update.newLecturerName.replace(/'/g, "''"), update.id],
          );

          await queryRunner.query('DELETE FROM tbl_teaching_assignments WHERE standard_id = $1', [update.id]);

          const assignmentRows = [
            {
              role: 'main',
              lecturerId: firstLecturer?.id ?? null,
              visitingLecturerId: firstVisitingLecturer?.id ?? null,
            },
            {
              role: 'assistant',
              lecturerId: secondLecturer?.id ?? null,
              visitingLecturerId: secondVisitingLecturer?.id ?? null,
            },
          ].filter((assignment) => assignment.lecturerId || assignment.visitingLecturerId);

          for (const assignment of assignmentRows) {
            await queryRunner.query(
              `
                INSERT INTO tbl_teaching_assignments
                  (type, role, lecturer_id, visiting_lecturer_id, standard_id, created_at, updated_at)
                VALUES ('standard', $1, $2, $3, $4, NOW(), NOW())
              `,
              [assignment.role, assignment.lecturerId, assignment.visitingLecturerId, update.id],
            );
          }
        }

        this.logger.log(`Đã cập nhật ${standardUpdates.length} bản ghi trong bảng standards với thông tin giảng viên`);
      }

      // Batch update requests để đánh dấu đã publish
      if (requestIds.length > 0) {
        const requestIdsList = requestIds.map((id) => `'${id}'`).join(',');
        await queryRunner.query(`
          UPDATE tbl_request_to_change_lecturer_info_in_standard 
          SET is_published = true, updated_at = NOW()
          WHERE id IN (${requestIdsList})
        `);

        this.logger.log(`Đã đánh dấu ${requestIds.length || 0} yêu cầu là đã ban hành`);
      }

      await queryRunner.commitTransaction();

      const result = {
        message: `Đã ban hành thành công ${requestIds.length || 0} yêu cầu`,
        publishedCount: requestIds.length,
        totalRequests: approvedRequests.length,
        standardsUpdated: standardUpdates.length,
        lecturersParsed: standardUpdates.length,
      };

      this.logger.log(
        `Ban hành hoàn tất: ${requestIds.length || 0}/${approvedRequests.length || 0} yêu cầu, ` +
          `${standardUpdates.length || 0} standards với giảng viên đã được parse`,
      );

      return result;
    } catch (error) {
      await queryRunner.rollbackTransaction();
      this.logger.error('Lỗi ban hành yêu cầu thay đổi thông tin giảng viên', error);
      throw new BadRequestException('Không thể ban hành yêu cầu thay đổi thông tin giảng viên');
    } finally {
      await queryRunner.release();
    }
  }
}
