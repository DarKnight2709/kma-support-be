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
import { assignLecturers, normalizeLecturerName } from 'src/shared/utils/utils';
import { ILike, In, QueryFailedError, Repository } from 'typeorm';
import {
  ApprovalActionRequestToChangeLecturerInfoInProjectDto,
  CreateRequestToChangeLecturerInfoInProjectDto,
  QueryRequestToChangeLecturerInfoInProjectDto,
  RejectionActionRequestToChangeLecturerInfoInProjectDto,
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
          createdAt: 'DESC',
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

  async facultyApprove(
    id: string,
    approvalDto: ApprovalActionRequestToChangeLecturerInfoInProjectDto,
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
          'Không thể duyệt yêu cầu đã được ban hành',
        );
      }

      request.facultyApproved = true;
      request.notes = approvalDto.notes || '';

      await this.requestRepository.save(request);

      this.logger.log(
        `Khoa đã duyệt yêu cầu thay đổi thông tin giảng viên đồ án ${id}`,
      );
      return { message: 'Khoa đã duyệt thành công', id };
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      this.logger.error(
        'Lỗi khi khoa duyệt yêu cầu thay đổi thông tin giảng viên đồ án',
        error,
      );
      throw new BadRequestException('Không thể thực hiện duyệt');
    }
  }

  async trainingApprove(
    id: string,
    approvalDto: ApprovalActionRequestToChangeLecturerInfoInProjectDto,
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
          'Không thể duyệt yêu cầu đã được ban hành',
        );
      }

      if (!request.facultyApproved) {
        throw new BadRequestException(
          'Chỉ có thể duyệt khi khoa đã duyệt trước đó',
        );
      }

      request.trainingApproved = true;
      request.notes = approvalDto.notes || '';

      await this.requestRepository.save(request);

      this.logger.log(
        `Đào tạo đã duyệt yêu cầu thay đổi thông tin giảng viên đồ án ${id}`,
      );
      return { message: 'Đào tạo đã duyệt thành công', id };
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof BadRequestException
      ) {
        throw error;
      }
      this.logger.error(
        'Lỗi khi đào tạo duyệt yêu cầu thay đổi thông tin giảng viên đồ án',
        error,
      );
      throw new BadRequestException('Không thể thực hiện duyệt');
    }
  }

  async trainingRejectFaculty(
    id: string,
    rejectionDto: RejectionActionRequestToChangeLecturerInfoInProjectDto,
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
          'Không thể bỏ duyệt yêu cầu đã được ban hành',
        );
      }

      if (!request.facultyApproved) {
        throw new BadRequestException(
          'Không thể bỏ duyệt vì Khoa chưa được duyệt',
        );
      }

      request.facultyApproved = false;
      request.trainingApproved = false;
      request.officeApproved = false;
      request.notes = rejectionDto.notes;

      await this.requestRepository.save(request);

      this.logger.log(
        `Đào tạo đã bỏ duyệt Khoa cho yêu cầu thay đổi thông tin giảng viên đồ án ${id}`,
      );
      return { message: 'Đào tạo đã bỏ duyệt Khoa', id };
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof BadRequestException
      ) {
        throw error;
      }
      this.logger.error('Lỗi khi đào tạo bỏ duyệt Khoa', error);
      throw new BadRequestException('Không thể thực hiện bỏ duyệt');
    }
  }

  async officeApprove(
    id: string,
    approvalDto: ApprovalActionRequestToChangeLecturerInfoInProjectDto,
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
          'Không thể duyệt yêu cầu đã được ban hành',
        );
      }

      if (!request.facultyApproved) {
        throw new BadRequestException(
          'Chỉ có thể duyệt khi khoa đã duyệt trước đó',
        );
      }
      if (!request.trainingApproved) {
        throw new BadRequestException(
          'Chỉ có thể duyệt khi đào tạo đã duyệt trước đó',
        );
      }

      request.officeApproved = true;
      request.notes = approvalDto.notes || '';

      await this.requestRepository.save(request);

      this.logger.log(
        `Văn phòng đã duyệt yêu cầu thay đổi thông tin giảng viên đồ án ${id}`,
      );
      return { message: 'Văn phòng đã duyệt thành công', id };
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof BadRequestException
      ) {
        throw error;
      }
      this.logger.error(
        'Lỗi khi văn phòng duyệt yêu cầu thay đổi thông tin giảng viên đồ án',
        error,
      );
      throw new BadRequestException('Không thể thực hiện duyệt');
    }
  }

  async officeRejectTraining(
    id: string,
    rejectionDto: RejectionActionRequestToChangeLecturerInfoInProjectDto,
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
          'Không thể bỏ duyệt yêu cầu đã được ban hành',
        );
      }

      if (!request.trainingApproved) {
        throw new BadRequestException(
          'Không thể bỏ duyệt vì Đào tạo chưa được duyệt',
        );
      }

      request.trainingApproved = false;
      request.officeApproved = false;
      request.notes = rejectionDto.notes;

      await this.requestRepository.save(request);

      this.logger.log(
        `Văn phòng đã bỏ duyệt Đào tạo cho yêu cầu thay đổi thông tin giảng viên đồ án ${id}`,
      );
      return { message: 'Văn phòng đã bỏ duyệt Đào tạo', id };
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof BadRequestException
      ) {
        throw error;
      }
      this.logger.error('Lỗi khi văn phòng bỏ duyệt Đào tạo', error);
      throw new BadRequestException('Không thể thực hiện bỏ duyệt');
    }
  }

  async officeReject(
    id: string,
    rejectionDto: RejectionActionRequestToChangeLecturerInfoInProjectDto,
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
          'Không thể bỏ duyệt yêu cầu đã được ban hành',
        );
      }

      request.facultyApproved = false;
      request.trainingApproved = false;
      request.officeApproved = false;
      request.notes = rejectionDto.notes;

      await this.requestRepository.save(request);

      this.logger.log(
        `Văn phòng đã bỏ duyệt yêu cầu thay đổi thông tin giảng viên đồ án ${id}`,
      );
      return {
        message: 'Văn phòng đã bỏ duyệt yêu cầu thay đổi thông tin giảng viên',
        id,
      };
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof BadRequestException
      ) {
        throw error;
      }
      this.logger.error(
        'Lỗi khi văn phòng bỏ duyệt yêu cầu thay đổi thông tin giảng viên đồ án',
        error,
      );
      throw new BadRequestException('Không thể thực hiện bỏ duyệt');
    }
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
