import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ProjectEntity } from 'src/database/entities/project.entity';
import { RequestToChangeLecturerInfoInProjectEntity } from 'src/database/entities/request-to-change-lecturer-info-in-project.entity';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { BatchApprovalTransitionDto } from 'src/shared/dto/approval-workflow-transition.dto';
import { BatchUpdateNotesDto } from 'src/shared/dto/batch-update-notes.dto';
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
  CreateRequestToChangeLecturerInfoInProjectDto,
  QueryRequestToChangeLecturerInfoInProjectDto,
} from './request-to-change-lecturer-info-in-project.dto';
import { AssignLecturerService, AssignLecturersResult } from 'src/shared/services/assign-lecturer.service';
import { ApprovalWorkflowService } from 'src/shared/services/approval-workflow.service';
import { ApprovalResourceType, ApprovalStepCode } from 'src/shared/approval/approval-workflow.types';

@Injectable()
export class RequestToChangeLecturerInfoInProjectService {
  private readonly logger = new Logger(RequestToChangeLecturerInfoInProjectService.name);

  constructor(
    @InjectRepository(RequestToChangeLecturerInfoInProjectEntity)
    private readonly requestRepository: Repository<RequestToChangeLecturerInfoInProjectEntity>,
    @InjectRepository(ProjectEntity)
    private readonly projectRepository: Repository<ProjectEntity>,
    private readonly dataSource: DataSource,
    private readonly assignLecturerService: AssignLecturerService,
    private readonly approvalWorkflowService: ApprovalWorkflowService,
  ) {}

  async create(createDto: CreateRequestToChangeLecturerInfoInProjectDto) {
    const projectIds = new Set(createDto.data.map((item) => item.projectId));
    const projects = await this.projectRepository.find({
      where: { id: In([...projectIds]) },
      select: {
        id: true,
        instructorName: true,
        studentName: true,
        topicName: true,
      },
    });

    if (projects.length !== projectIds.size) {
      throw new NotFoundException('Không tìm thấy đồ án nào');
    }

    const existingRequest = await this.requestRepository.findOne({
      where: {
        projectId: In([...projectIds]),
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
        const project = projects.find((p) => p.id === item.projectId);

        if (!project) {
          throw new NotFoundException(`Không tìm thấy đồ án`);
        }

        if (project?.instructorName?.toLowerCase().trim() === item.newLecturerName.toLowerCase().trim()) {
          throw new BadRequestException(
            `Tên giảng viên mới ${item.newLecturerName} đã tồn tại trong đồ án ${project?.studentName} - ${project?.topicName}`,
          );
        }

        return this.requestRepository.create({
          ...item,
          oldLecturerName: project?.instructorName || '',
          notes: item?.notes || '',
        });
      });

      return await this.requestRepository.save(requests);
    } catch (error) {
      if (error instanceof NotFoundException || error instanceof BadRequestException) {
        throw error;
      }
      this.logger.error('Lỗi tạo yêu cầu thay đổi thông tin giảng viên đồ án', error);
      if (error instanceof QueryFailedError) {
        throw new ConflictException(
          'Yêu cầu thay đổi thông tin giảng viên đã tồn tại vui lòng xoá bản ghi cũ để tạo mới',
        );
      }
      throw new BadRequestException('Không thể tạo yêu cầu thay đổi thông tin giảng viên');
    }
  }

  async findAll(queryDto: QueryRequestToChangeLecturerInfoInProjectDto) {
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

      const whereConditions: FindOptionsWhere<RequestToChangeLecturerInfoInProjectEntity> = {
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
          newLecturerName: 'ASC',
        },
        relations: {
          approvalWorkflowInstance: true,
          project: {
            projectBatch: true,
            academicYear: true,
            facultyDepartment: true,
            educationalSystem: true,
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
          project: {
            id: true,
            studentName: true,
            studentCode: true,
            topicName: true,
            instructorName: true,
            projectBatch: {
              id: true,
              name: true,
            },
            academicYear: {
              id: true,
              yearCode: true,
            },
            facultyDepartment: {
              id: true,
              name: true,
              code: true,
            },
            educationalSystem: {
              id: true,
              educationLevels: true,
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
      this.logger.error('Lỗi lấy danh sách yêu cầu thay đổi thông tin giảng viên đồ án', error);
      throw new BadRequestException('Không thể lấy danh sách yêu cầu thay đổi thông tin giảng viên');
    }
  }

  async findOne(id: string) {
    const request = await this.requestRepository.findOne({
      where: { id },
      relations: {
        project: {
          academicYear: true,
          facultyDepartment: true,
          educationalSystem: true,
        },
      },
    });

    if (!request) {
      throw new NotFoundException('Không tìm thấy yêu cầu thay đổi thông tin giảng viên');
    }

    return request;
  }

  async batchUpdateNotes(dto: BatchUpdateNotesDto): Promise<RequestToChangeLecturerInfoInProjectEntity[]> {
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
      this.logger.error('Lỗi xóa vĩnh viễn yêu cầu thay đổi thông tin giảng viên đồ án', error);
      throw new BadRequestException('Không thể xóa vĩnh viễn yêu cầu thay đổi thông tin giảng viên');
    }
  }

  // Khoa chỉ có thể duyệt khi quy chuẩn chưa được duyệt
  async batchFacultyApprove(dto: BatchApprovalTransitionDto, permission: CurrentPermissionType, isAdmin: boolean) {
    await this.dataSource.transaction(async (manager) => {
      await this.approvalWorkflowService.batchTransition(manager, {
        resourceType: ApprovalResourceType.RequestChangeLecturerInProject,
        stepCode: ApprovalStepCode.Faculty,
        items: dto.items,
        entityTarget: RequestToChangeLecturerInfoInProjectEntity,
        where: {
          isPublished: false,
        },
        select: {
          id: true,
          isPublished: true,
          project: {
            id: true,
            facultyDepartmentId: true,
          },
        },
        relations: {
          project: true,
        },
        emptyMessage: 'Không tìm thấy yêu cầu nào',
        invalidMessage: 'Danh sách ID yêu cầu không hợp lệ',
        validateEntities: (requests) => {
          for (const request of requests) {
            if (
              !isAdmin &&
              request?.project?.facultyDepartmentId &&
              !permission.scope.includes(request.project.facultyDepartmentId)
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
        resourceType: ApprovalResourceType.RequestChangeLecturerInProject,
        stepCode: ApprovalStepCode.Training,
        items: dto.items,
        entityTarget: RequestToChangeLecturerInfoInProjectEntity,
        where: {
          isPublished: false,
        },
        select: {
          id: true,
          isPublished: true,
          notes: true,
          project: {
            id: true,
            facultyDepartmentId: true,
          },
        },
        relations: {
          project: true,
        },
        emptyMessage: 'Không tìm thấy yêu cầu nào',
        invalidMessage: 'Danh sách ID yêu cầu không hợp lệ',
        validateEntities: (requests) => {
          for (const request of requests) {
            if (
              !isAdmin &&
              request?.project?.facultyDepartmentId &&
              !permission.scope.includes(request.project.facultyDepartmentId)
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
        resourceType: ApprovalResourceType.RequestChangeLecturerInProject,
        stepCode: ApprovalStepCode.Office,
        items: dto.items,
        entityTarget: RequestToChangeLecturerInfoInProjectEntity,
        where: {
          isPublished: false,
        },
        select: {
          id: true,
          isPublished: true,
          notes: true,
          project: {
            id: true,
            facultyDepartmentId: true,
          },
        },
        relations: {
          project: true,
        },
        emptyMessage: 'Không tìm thấy yêu cầu nào',
        invalidMessage: 'Danh sách ID yêu cầu không hợp lệ',
        validateEntities: (requests) => {
          for (const request of requests) {
            if (
              !isAdmin &&
              request?.project?.facultyDepartmentId &&
              !permission.scope.includes(request.project.facultyDepartmentId)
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

  async publish() {
    const queryRunner = this.projectRepository.manager.connection.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const approvedRequests = await this.requestRepository.find({
        where: {
          approvalWorkflowInstance: { currentLevel: MoreThanOrEqual(3) },
          isPublished: false,
        },
        relations: {
          approvalWorkflowInstance: true,
          project: {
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

      this.logger.log(`Bắt đầu ban hành ${approvedRequests.length || 0} yêu cầu đồ án`);

      const projectUpdates: Array<{
        id: string;
        newLecturerName: string;
        lecturerAssignment: AssignLecturersResult;
      }> = [];
      const requestIds: string[] = [];

      const lecturerData = await this.assignLecturerService.assign(
        approvedRequests.map((item) => ({
          lecturerName: item.newLecturerName,
          educationalSystem: item.project.educationalSystem || undefined,
          allowTwoLecturersOverride: true,
        })),
      );

      for (const request of approvedRequests) {
        if (!request.project) {
          this.logger.warn(`Request ${request.id} không có thông tin đồ án, bỏ qua`);
          continue;
        }

        const lecturerAssignment = lecturerData.get(request.newLecturerName)!;

        projectUpdates.push({
          id: request.projectId,
          newLecturerName: request.newLecturerName,
          lecturerAssignment,
        });

        requestIds.push(request.id);
      }

      let projectUpdateCount = 0;
      for (const update of projectUpdates) {
        const { firstLecturer, secondLecturer, firstVisitingLecturer, secondVisitingLecturer } =
          update.lecturerAssignment;

        await queryRunner.query(
          `
            UPDATE tbl_projects 
            SET instructor_name = $1,
                updated_at = NOW()
            WHERE id = $2
          `,
          [update.newLecturerName, update.id],
        );

        await queryRunner.query('DELETE FROM tbl_teaching_assignments WHERE project_id = $1', [update.id]);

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
                (type, role, lecturer_id, visiting_lecturer_id, project_id, created_at, updated_at)
              VALUES ('project', $1, $2, $3, $4, NOW(), NOW())
            `,
            [assignment.role, assignment.lecturerId, assignment.visitingLecturerId, update.id],
          );
        }

        projectUpdateCount += 1;
      }

      if (requestIds.length > 0) {
        await queryRunner.query(
          `
            UPDATE tbl_request_to_change_lecturer_info_in_project 
            SET is_published = true, updated_at = NOW()
            WHERE id = ANY($1::uuid[])
          `,
          [requestIds],
        );

        this.logger.log(`Đã đánh dấu ${requestIds.length || 0} yêu cầu đồ án là đã ban hành`);
      }

      await queryRunner.commitTransaction();

      const result = {
        message: `Đã ban hành thành công ${requestIds.length || 0} yêu cầu`,
        publishedCount: requestIds.length,
        totalRequests: approvedRequests.length,
        projectsUpdated: projectUpdateCount,
        lecturersParsed: projectUpdates.length,
      };

      this.logger.log(
        `Ban hành hoàn tất: ${requestIds.length || 0}/${
          approvedRequests.length || 0
        } yêu cầu, ${projectUpdateCount || 0} đồ án đã được cập nhật`,
      );

      return result;
    } catch (error) {
      await queryRunner.rollbackTransaction();
      this.logger.error('Lỗi ban hành yêu cầu thay đổi thông tin giảng viên đồ án', error);
      throw new BadRequestException('Không thể ban hành yêu cầu thay đổi thông tin giảng viên');
    } finally {
      await queryRunner.release();
    }
  }
}
