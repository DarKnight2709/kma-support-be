import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ProjectEntity } from 'src/database/entities/project.entity';
import { RequestToChangeLecturerInfoInProjectEntity } from 'src/database/entities/request-to-change-lecturer-info-in-project.entity';
import { UserEntity } from 'src/database/entities/user.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { BatchApprovalActionDto } from 'src/shared/dto/ApprovalActionDto.dto';
import { assignLecturers, normalizeLecturerName } from 'src/shared/utils/utils';
import { DataSource, ILike, In, QueryFailedError, Repository } from 'typeorm';
import {
  CreateRequestToChangeLecturerInfoInProjectDto,
  QueryRequestToChangeLecturerInfoInProjectDto,
  UpdateRequestToChangeLecturerInfoInProjectDto,
} from './request-to-change-lecturer-info-in-project.dto';

@Injectable()
export class RequestToChangeLecturerInfoInProjectService {
  private readonly logger = new Logger(
    RequestToChangeLecturerInfoInProjectService.name,
  );

  constructor(
    @InjectRepository(RequestToChangeLecturerInfoInProjectEntity)
    private readonly requestRepository: Repository<RequestToChangeLecturerInfoInProjectEntity>,
    @InjectRepository(ProjectEntity)
    private readonly projectRepository: Repository<ProjectEntity>,
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
    @InjectRepository(VisitingLecturerEntity)
    private readonly visitingLecturerRepository: Repository<VisitingLecturerEntity>,
    private readonly dataSource: DataSource,
  ) {}

  async create(createDto: CreateRequestToChangeLecturerInfoInProjectDto) {
    try {
      const projectIds = createDto.data.map((item) => item.projectId);
      const projects = await this.projectRepository.find({
        where: { id: In(projectIds) },
        select: {
          id: true,
          instructorName: true,
          studentName: true,
          topicName: true,
        },
      });

      if (projects.length !== projectIds.length) {
        throw new NotFoundException('Không tìm thấy đồ án nào');
      }

      const requests = createDto.data.map((item) => {
        const project = projects.find((p) => p.id === item.projectId);

        if (!project) {
          throw new NotFoundException(`Không tìm thấy đồ án`);
        }

        if (
          project?.instructorName?.toLowerCase().trim() ===
          item.newLecturerName.toLowerCase().trim()
        ) {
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
      if (
        error instanceof NotFoundException ||
        error instanceof BadRequestException
      ) {
        throw error;
      }
      this.logger.error(
        'Lỗi tạo yêu cầu thay đổi thông tin giảng viên đồ án',
        error,
      );
      if (error instanceof QueryFailedError) {
        throw new ConflictException(
          'Yêu cầu thay đổi thông tin giảng viên đã tồn tại vui lòng xoá bản ghi cũ để tạo mới',
        );
      }
      throw new BadRequestException(
        'Không thể tạo yêu cầu thay đổi thông tin giảng viên',
      );
    }
  }

  async findAll(queryDto: QueryRequestToChangeLecturerInfoInProjectDto) {
    try {
      const {
        page = 1,
        limit = 10,
        search,
        trainingApproved,
        facultyApproved,
        officeApproved,
        isPublished,
        includeDeleted = false,
      } = queryDto;
      const skip = (page - 1) * limit;

      const whereConditions: Record<string, boolean | undefined> = {
        trainingApproved:
          trainingApproved !== undefined ? trainingApproved : undefined,
        facultyApproved:
          facultyApproved !== undefined ? facultyApproved : undefined,
        officeApproved:
          officeApproved !== undefined ? officeApproved : undefined,
        isPublished: isPublished !== undefined ? isPublished : undefined,
      };

      const [data, total] = await this.requestRepository.findAndCount({
        where: {
          ...whereConditions,
          newLecturerName: search ? ILike(`%${search}%`) : undefined,
        },
        skip,
        take: limit,
        order: {
          project: {
            studentName: 'ASC',
          },
        },
        withDeleted: includeDeleted,
        relations: {
          project: {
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
          trainingApproved: true,
          facultyApproved: true,
          officeApproved: true,
          isPublished: true,
          createdAt: true,
          updatedAt: true,
          project: {
            id: true,
            studentName: true,
            studentCode: true,
            topicName: true,
            instructorName: true,
            projectBatch: true,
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
      this.logger.error(
        'Lỗi lấy danh sách yêu cầu thay đổi thông tin giảng viên đồ án',
        error,
      );
      throw new BadRequestException(
        'Không thể lấy danh sách yêu cầu thay đổi thông tin giảng viên',
      );
    }
  }

  async findOne(id: string, includeDeleted = false) {
    try {
      const request = await this.requestRepository.findOne({
        where: { id },
        withDeleted: includeDeleted,
        relations: {
          project: {
            academicYear: true,
            facultyDepartment: true,
            educationalSystem: true,
          },
        },
      });

      if (!request) {
        throw new NotFoundException(
          'Không tìm thấy yêu cầu thay đổi thông tin giảng viên',
        );
      }

      return request;
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      this.logger.error(
        'Lỗi lấy thông tin yêu cầu thay đổi thông tin giảng viên đồ án',
        error,
      );
      throw new BadRequestException(
        'Không thể lấy thông tin yêu cầu thay đổi thông tin giảng viên',
      );
    }
  }

  async update(
    id: string,
    updateDto: UpdateRequestToChangeLecturerInfoInProjectDto,
  ) {
    try {
      const request = await this.requestRepository.findOne({
        where: { id },
      });

      if (!request) {
        throw new NotFoundException(
          'Không tìm thấy yêu cầu thay đổi thông tin giảng viên',
        );
      }

      if (request.isPublished) {
        throw new BadRequestException(
          'Không thể cập nhật yêu cầu đã được ban hành',
        );
      }

      if (updateDto.projectId) {
        const project = await this.projectRepository.findOne({
          where: { id: updateDto.projectId },
        });

        if (!project) {
          throw new NotFoundException('Không tìm thấy đồ án');
        }
      }

      Object.assign(request, updateDto);

      return await this.requestRepository.save(request);
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof BadRequestException
      ) {
        throw error;
      }

      this.logger.error(
        'Lỗi cập nhật yêu cầu thay đổi thông tin giảng viên đồ án',
        error,
      );
      if (error instanceof QueryFailedError) {
        throw new ConflictException(
          'Yêu cầu thay đổi thông tin giảng viên đã tồn tại',
        );
      }
      throw new BadRequestException(
        'Không thể cập nhật yêu cầu thay đổi thông tin giảng viên',
      );
    }
  }

  async hardRemove(id: string) {
    try {
      const request = await this.findOne(id, true);

      if (request.isPublished) {
        throw new BadRequestException(
          'Không thể xóa vĩnh viễn yêu cầu đã được ban hành',
        );
      }

      await this.requestRepository.remove(request);

      return { id };
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      this.logger.error(
        'Lỗi xóa vĩnh viễn yêu cầu thay đổi thông tin giảng viên đồ án',
        error,
      );
      throw new BadRequestException(
        'Không thể xóa vĩnh viễn yêu cầu thay đổi thông tin giảng viên',
      );
    }
  }

  // Khoa chỉ có thể duyệt khi quy chuẩn chưa được duyệt
  async batchFacultyApprove(
    dto: BatchApprovalActionDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ): Promise<{
    success: number;
    failed: number;
    errors: Array<{
      projectId: string;
      requestId: string;
      studentName: string;
      error: string;
    }>;
  }> {
    const results = {
      success: 0,
      failed: 0,
      errors: [] as Array<{
        projectId: string;
        requestId: string;
        studentName: string;
        error: string;
      }>,
    };

    return await this.dataSource.transaction(async (manager) => {
      const ids = new Set(dto.data.map((s) => s.id));
      const requests = await manager.find(
        RequestToChangeLecturerInfoInProjectEntity,
        {
          where: {
            id: In(Array.from(ids)),
            isPublished: false,
            facultyApproved: false,
            trainingApproved: false,
            officeApproved: false,
          },
          select: {
            id: true,
            isPublished: true,
            facultyApproved: true,
            trainingApproved: true,
            officeApproved: true,
            notes: true,
            project: {
              id: true,
              studentName: true,
              facultyDepartmentId: true,
            },
          },
          relations: {
            project: true,
          },
        },
      );

      if (requests.length === 0) {
        throw new NotFoundException(
          'Không tìm thấy yêu cầu thay đổi thông tin giảng viên nào',
        );
      }

      if (requests.length !== ids.size) {
        throw new BadRequestException(
          'Danh sách ID yêu cầu thay đổi thông tin giảng viên không hợp lệ',
        );
      }

      const requestsToUpdate: RequestToChangeLecturerInfoInProjectEntity[] = [];
      for (const request of requests) {
        const requestDto = dto.data.find((s) => s.id === request.id);
        if (
          !isAdmin &&
          request.project?.facultyDepartmentId &&
          !permission.scope.includes(request.project.facultyDepartmentId)
        ) {
          results.failed++;
          results.errors.push({
            projectId: request.projectId,
            requestId: request.id,
            studentName: request.project.studentName,
            error:
              'Không có quyền truy cập yêu cầu thay đổi thông tin giảng viên này',
          });
          continue;
        }
        try {
          request.facultyApproved = requestDto?.facultyApproved === true;
          request.notes = requestDto?.notes || request.notes;
          requestsToUpdate.push(request);
          results.success++;
        } catch (error: any) {
          results.failed++;
          results.errors.push({
            projectId: request.projectId,
            requestId: request.id,
            studentName: request.project.studentName,
            error: error.message,
          });
        }
      }

      if (requestsToUpdate.length > 0) {
        await manager.save(
          RequestToChangeLecturerInfoInProjectEntity,
          requestsToUpdate,
        );
      }

      return results;
    });
  }

  // Đào tạo có thể duyệt đào tạo khi khoa đã duyệt trước đó, và có thể bỏ duyệt của khoa
  async batchTrainingApprove(
    dto: BatchApprovalActionDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ): Promise<{
    success: number;
    failed: number;
    errors: Array<{
      projectId: string;
      requestId: string;
      studentName: string;
      error: string;
    }>;
  }> {
    const results = {
      success: 0,
      failed: 0,
      errors: [] as Array<{
        projectId: string;
        requestId: string;
        studentName: string;
        error: string;
      }>,
    };

    return await this.dataSource.transaction(async (manager) => {
      const ids = new Set(dto.data.map((s) => s.id));
      const requests = await manager.find(
        RequestToChangeLecturerInfoInProjectEntity,
        {
          where: {
            id: In(Array.from(ids)),
            isPublished: false,
            facultyApproved: true,
            trainingApproved: false,
          },
          select: {
            id: true,
            isPublished: true,
            facultyApproved: true,
            trainingApproved: true,
            officeApproved: true,
            notes: true,
            project: {
              id: true,
              studentName: true,
              facultyDepartmentId: true,
            },
          },
          relations: {
            project: true,
          },
        },
      );

      if (requests.length === 0) {
        throw new NotFoundException(
          'Không tìm thấy yêu cầu thay đổi thông tin giảng viên nào hoặc yêu cầu thay đổi thông tin giảng viên chưa được khoa duyệt trước đó',
        );
      }

      if (requests.length !== ids.size) {
        throw new BadRequestException(
          'Danh sách yêu cầu thay đổi thông tin giảng viên không hợp lệ. Đào tạo chỉ có thể duyệt khi khoa đã duyệt trước đó. Vui lòng kiểm tra lại danh sách yêu cầu thay đổi thông tin giảng viên',
        );
      }

      const requestsToUpdate: RequestToChangeLecturerInfoInProjectEntity[] = [];
      for (const request of requests) {
        const requestDto = dto.data.find((s) => s.id === request.id);
        if (
          requestDto?.facultyApproved === false &&
          requestDto?.trainingApproved === true
        ) {
          results.failed++;
          results.errors.push({
            projectId: request.projectId,
            requestId: request.id,
            studentName: request.project.studentName,
            error:
              'Không thể duyệt khi khoa chưa duyệt trước đó. Vui lòng kiểm tra lại danh sách yêu cầu thay đổi thông tin giảng viên',
          });
          continue;
        }
        if (
          !isAdmin &&
          request.project?.facultyDepartmentId &&
          !permission.scope.includes(request.project.facultyDepartmentId)
        ) {
          results.failed++;
          results.errors.push({
            projectId: request.projectId,
            requestId: request.id,
            studentName: request.project.studentName,
            error:
              'Không có quyền truy cập yêu cầu thay đổi thông tin giảng viên này',
          });
          continue;
        }
        try {
          request.facultyApproved = requestDto?.facultyApproved === true;
          request.trainingApproved = requestDto?.trainingApproved === true;
          request.notes = requestDto?.notes || request.notes;
          requestsToUpdate.push(request);
          results.success++;
        } catch (error: any) {
          results.failed++;
          results.errors.push({
            projectId: request.projectId,
            requestId: request.id,
            studentName: request.project.studentName,
            error: error.message,
          });
        }
      }

      if (requestsToUpdate.length > 0) {
        await manager.save(
          RequestToChangeLecturerInfoInProjectEntity,
          requestsToUpdate,
        );
      }

      return results;
    });
  }

  // Văn phòng có thể bỏ duyệt đào tạo khi đào tạo đã duyệt trước đó
  async batchOfficeApprove(
    dto: BatchApprovalActionDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ): Promise<{
    success: number;
    failed: number;
    errors: Array<{
      projectId: string;
      requestId: string;
      studentName: string;
      error: string;
    }>;
  }> {
    const results = {
      success: 0,
      failed: 0,
      errors: [] as Array<{
        projectId: string;
        requestId: string;
        studentName: string;
        error: string;
      }>,
    };

    return await this.dataSource.transaction(async (manager) => {
      const ids = new Set(dto.data.map((s) => s.id));
      const requests = await manager.find(
        RequestToChangeLecturerInfoInProjectEntity,
        {
          where: {
            id: In(Array.from(ids)),
            isPublished: false,
            facultyApproved: true,
            trainingApproved: true,
            officeApproved: false,
          },
          select: {
            id: true,
            isPublished: true,
            facultyApproved: true,
            trainingApproved: true,
            officeApproved: true,
            notes: true,
            project: {
              id: true,
              studentName: true,
              facultyDepartmentId: true,
            },
          },
          relations: {
            project: true,
          },
        },
      );

      if (requests.length === 0) {
        throw new NotFoundException(
          'Không tìm thấy yêu cầu thay đổi thông tin giảng viên nào hoặc yêu cầu thay đổi thông tin giảng viên chưa được đào tạo duyệt trước đó',
        );
      }

      if (requests.length !== ids.size) {
        throw new BadRequestException(
          'Danh sách yêu cầu thay đổi thông tin giảng viên không hợp lệ. Chỉ có thể bỏ duyệt khi đào tạo đã duyệt trước đó. Vui lòng kiểm tra lại danh sách yêu cầu thay đổi thông tin giảng viên',
        );
      }

      const requestsToUpdate: RequestToChangeLecturerInfoInProjectEntity[] = [];
      for (const request of requests) {
        const requestDto = dto.data.find((s) => s.id === request.id);
        if (
          requestDto?.trainingApproved === false &&
          requestDto?.officeApproved === true
        ) {
          results.failed++;
          results.errors.push({
            projectId: request.projectId,
            requestId: request.id,
            studentName: request.project.studentName,
            error:
              'Không thể bỏ duyệt khi đào tạo chưa duyệt trước đó. Vui lòng kiểm tra lại danh sách yêu cầu thay đổi thông tin giảng viên',
          });
          continue;
        }
        if (
          !isAdmin &&
          request.project?.facultyDepartmentId &&
          !permission.scope.includes(request.project.facultyDepartmentId)
        ) {
          results.failed++;
          results.errors.push({
            projectId: request.projectId,
            requestId: request.id,
            studentName: request.project.studentName,
            error:
              'Không có quyền truy cập yêu cầu thay đổi thông tin giảng viên này',
          });
          continue;
        }
        try {
          request.facultyApproved = true;
          request.trainingApproved = requestDto?.trainingApproved === true;
          request.officeApproved = requestDto?.officeApproved === true;
          request.notes = requestDto?.notes || request.notes;
          requestsToUpdate.push(request);
          results.success++;
        } catch (error: any) {
          results.failed++;
          results.errors.push({
            projectId: request.projectId,
            requestId: request.id,
            studentName: request.project.studentName,
            error: error.message,
          });
        }
      }

      if (requestsToUpdate.length > 0) {
        await manager.save(
          RequestToChangeLecturerInfoInProjectEntity,
          requestsToUpdate,
        );
      }

      return results;
    });
  }

  async publish() {
    const queryRunner =
      this.projectRepository.manager.connection.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const approvedRequests = await this.requestRepository.find({
        where: {
          officeApproved: true,
          isPublished: false,
        },
        relations: {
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

      this.logger.log(
        `Bắt đầu ban hành ${approvedRequests.length || 0} yêu cầu đồ án`,
      );

      const [users, visitingLecturers] = await Promise.all([
        this.userRepository.find({
          select: { id: true, fullName: true, facultyDepartmentId: true },
          withDeleted: false,
        }),
        this.visitingLecturerRepository.find({
          select: { id: true, fullName: true, facultyDepartmentId: true },
          withDeleted: false,
        }),
      ]);

      const userMap = new Map<string, UserEntity>();
      const userByIdMap = new Map<string, UserEntity>();
      const visitingLecturerMap = new Map<string, VisitingLecturerEntity>();
      const visitingLecturerByIdMap = new Map<string, VisitingLecturerEntity>();

      for (const user of users) {
        const normalizedName = normalizeLecturerName(user.fullName);
        if (normalizedName) {
          userMap.set(normalizedName, user);
        }
        userByIdMap.set(user.id, user);
      }

      for (const vl of visitingLecturers) {
        const normalizedName = normalizeLecturerName(vl.fullName);
        if (normalizedName) {
          visitingLecturerMap.set(normalizedName, vl);
        }
        visitingLecturerByIdMap.set(vl.id, vl);
      }

      const projectUpdates: Array<{
        id: string;
        newLecturerName: string;
        lecturerAssignment: {
          firstLecturerId: string | null;
          secondLecturerId: string | null;
          firstVisitingLecturerId: string | null;
          secondVisitingLecturerId: string | null;
          isFirstVisitingLecturer: boolean;
          isSecondVisitingLecturer: boolean;
        };
        currentFacultyDepartmentId?: string | null;
        calculatedFacultyDepartmentId?: string | null;
      }> = [];
      const requestIds: string[] = [];

      for (const request of approvedRequests) {
        if (!request.project) {
          this.logger.warn(
            `Request ${request.id} không có thông tin đồ án, bỏ qua`,
          );
          continue;
        }

        const lecturerAssignment = assignLecturers(
          request.newLecturerName,
          userMap,
          visitingLecturerMap,
          request.project.educationalSystem || undefined,
          true,
        );

        const calculatedFacultyDepartmentId = this.resolveFacultyDepartmentId(
          lecturerAssignment,
          userByIdMap,
          visitingLecturerByIdMap,
        );

        projectUpdates.push({
          id: request.projectId,
          newLecturerName: request.newLecturerName,
          lecturerAssignment,
          currentFacultyDepartmentId: request.project.facultyDepartmentId,
          calculatedFacultyDepartmentId,
        });

        requestIds.push(request.id);
      }

      let projectUpdateCount = 0;
      for (const update of projectUpdates) {
        const {
          firstLecturerId,
          secondLecturerId,
          firstVisitingLecturerId,
          secondVisitingLecturerId,
          isFirstVisitingLecturer,
          isSecondVisitingLecturer,
        } = update.lecturerAssignment;

        const facultyDepartmentId =
          update.calculatedFacultyDepartmentId ??
          update.currentFacultyDepartmentId ??
          null;

        await queryRunner.query(
          `
            UPDATE tbl_projects 
            SET instructor_name = $1,
                first_lecturer_id = $2,
                second_lecturer_id = $3,
                first_visiting_lecturer_id = $4,
                second_visiting_lecturer_id = $5,
                is_first_visiting_lecturer = $6,
                is_second_visiting_lecturer = $7,
                faculty_department_id = $8,
                updated_at = NOW()
            WHERE id = $9
          `,
          [
            update.newLecturerName,
            firstLecturerId || null,
            secondLecturerId || null,
            firstVisitingLecturerId || null,
            secondVisitingLecturerId || null,
            isFirstVisitingLecturer,
            isSecondVisitingLecturer,
            facultyDepartmentId,
            update.id,
          ],
        );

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

        this.logger.log(
          `Đã đánh dấu ${requestIds.length || 0} yêu cầu đồ án là đã ban hành`,
        );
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
      this.logger.error(
        'Lỗi ban hành yêu cầu thay đổi thông tin giảng viên đồ án',
        error,
      );
      throw new BadRequestException(
        'Không thể ban hành yêu cầu thay đổi thông tin giảng viên',
      );
    } finally {
      await queryRunner.release();
    }
  }

  private resolveFacultyDepartmentId(
    assignment: {
      firstLecturerId: string | null;
      firstVisitingLecturerId: string | null;
    },
    userById: Map<string, UserEntity>,
    visitingById: Map<string, VisitingLecturerEntity>,
  ): string | null | undefined {
    if (assignment.firstLecturerId) {
      return userById.get(assignment.firstLecturerId)?.facultyDepartmentId;
    }

    if (assignment.firstVisitingLecturerId) {
      return visitingById.get(assignment.firstVisitingLecturerId)
        ?.facultyDepartmentId;
    }

    return undefined;
  }
}
