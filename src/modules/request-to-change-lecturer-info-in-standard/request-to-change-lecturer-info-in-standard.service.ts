import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { RequestToChangeLecturerInfoInStandardEntity } from 'src/database/entities/request-to-change-lecturer-info-in-standard.entity';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { TimetableEntity } from 'src/database/entities/timetable.entity';
import { UserEntity } from 'src/database/entities/user.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { BatchApprovalActionDto } from 'src/shared/dto/ApprovalActionDto.dto';
import { assignLecturers, normalizeLecturerName } from 'src/shared/utils/utils';
import { DataSource, ILike, In, QueryFailedError, Repository } from 'typeorm';
import {
  CreateRequestToChangeLecturerInfoInStandardDto,
  QueryRequestToChangeLecturerInfoInStandardDto,
  UpdateRequestToChangeLecturerInfoInStandardDto,
} from './request-to-change-lecturer-info-in-standard.dto';

@Injectable()
export class RequestToChangeLecturerInfoInStandardService {
  private readonly logger = new Logger(
    RequestToChangeLecturerInfoInStandardService.name,
  );

  constructor(
    @InjectRepository(RequestToChangeLecturerInfoInStandardEntity)
    private readonly requestRepository: Repository<RequestToChangeLecturerInfoInStandardEntity>,
    @InjectRepository(StandardEntity)
    private readonly standardRepository: Repository<StandardEntity>,
    @InjectRepository(TimetableEntity)
    private readonly timetableRepository: Repository<TimetableEntity>,
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
    @InjectRepository(VisitingLecturerEntity)
    private readonly visitingLecturerRepository: Repository<VisitingLecturerEntity>,
    @InjectRepository(EducationalSystemEntity)
    private readonly educationalSystemRepository: Repository<EducationalSystemEntity>,
    private readonly dataSource: DataSource,
  ) {}

  async create(createDto: CreateRequestToChangeLecturerInfoInStandardDto) {
    try {
      const standardIds = createDto.data.map((item) => item.standardId);
      const standards = await this.standardRepository.find({
        where: { id: In(standardIds) },
        select: {
          id: true,
          lecturerName: true,
          className: true,
          notes: true,
        },
      });

      if (standards.length !== standardIds.length) {
        throw new NotFoundException('Không tìm thấy quy chuẩn nào');
      }

      const requests = createDto.data.map((item) => {
        const standard = standards.find((s) => s.id === item.standardId);

        if (!standard) {
          throw new NotFoundException(`Không tìm thấy quy chuẩn`);
        }

        if (
          standard?.lecturerName?.toLowerCase().trim() ===
          item.newLecturerName.toLowerCase().trim()
        ) {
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
      const newRequests = await this.requestRepository.save(requests);

      return newRequests;
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof BadRequestException
      ) {
        throw error;
      }
      this.logger.error('Lỗi tạo yêu cầu thay đổi thông tin giảng viên', error);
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

  async findAll(queryDto: QueryRequestToChangeLecturerInfoInStandardDto) {
    try {
      const {
        page = 1,
        limit = 10,
        search,
        trainingApproved,
        facultyApproved,
        educationApproved,
        isPublished,
        includeDeleted = false,
      } = queryDto;
      const skip = (page - 1) * limit;

      const whereConditions: any = {
        trainingApproved:
          trainingApproved !== undefined ? trainingApproved : undefined,
        facultyApproved:
          facultyApproved !== undefined ? facultyApproved : undefined,
        educationApproved:
          educationApproved !== undefined ? educationApproved : undefined,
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
          standard: {
            className: 'ASC',
          },
        },
        withDeleted: includeDeleted,
        relations: {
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
          trainingApproved: true,
          facultyApproved: true,
          educationApproved: true,
          isPublished: true,
          createdAt: true,
          updatedAt: true,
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
      this.logger.error(
        'Lỗi lấy danh sách yêu cầu thay đổi thông tin giảng viên',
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
          standard: {
            course: true,
            academicYear: true,
            facultyDepartment: true,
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
        'Lỗi lấy thông tin yêu cầu thay đổi thông tin giảng viên',
        error,
      );
      throw new BadRequestException(
        'Không thể lấy thông tin yêu cầu thay đổi thông tin giảng viên',
      );
    }
  }

  async update(
    id: string,
    updateDto: UpdateRequestToChangeLecturerInfoInStandardDto,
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

      // Kiểm tra không cho phép cập nhật khi đã publish
      if (request.isPublished) {
        throw new BadRequestException(
          'Không thể cập nhật yêu cầu đã được ban hành',
        );
      }

      // Kiểm tra standardId mới nếu có
      if (updateDto.standardId) {
        const standard = await this.standardRepository.findOne({
          where: { id: updateDto.standardId },
        });

        if (!standard) {
          throw new NotFoundException('Không tìm thấy quy chuẩn');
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
        'Lỗi cập nhật yêu cầu thay đổi thông tin giảng viên',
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
        'Lỗi xóa vĩnh viễn yêu cầu thay đổi thông tin giảng viên',
        error,
      );
      throw new BadRequestException(
        'Không thể xóa vĩnh viễn yêu cầu thay đổi thông tin giảng viên',
      );
    }
  }

  // === APPROVAL WORKFLOW METHODS ===

  // Khoa chỉ có thể duyệt khi quy chuẩn chưa được duyệt
  async batchFacultyApprove(
    dto: BatchApprovalActionDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ): Promise<{
    success: number;
    failed: number;
    errors: Array<{
      standardId: string;
      requestId: string;
      className: string;
      error: string;
    }>;
  }> {
    const results = {
      success: 0,
      failed: 0,
      errors: [] as Array<{
        standardId: string;
        requestId: string;
        className: string;
        error: string;
      }>,
    };

    return await this.dataSource.transaction(async (manager) => {
      const ids = new Set(dto.data.map((s) => s.id));
      const requests = await manager.find(
        RequestToChangeLecturerInfoInStandardEntity,
        {
          where: {
            id: In(Array.from(ids)),
            isPublished: false,
            facultyApproved: false,
            trainingApproved: false,
            educationApproved: false,
          },
          select: {
            id: true,
            isPublished: true,
            facultyApproved: true,
            trainingApproved: true,
            educationApproved: true,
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

      const requestsToUpdate: RequestToChangeLecturerInfoInStandardEntity[] =
        [];
      for (const request of requests) {
        const requestDto = dto.data.find((s) => s.id === request.id);
        if (
          !isAdmin &&
          request.standard?.facultyDepartmentId &&
          !permission.scope.includes(request.standard.facultyDepartmentId)
        ) {
          results.failed++;
          results.errors.push({
            standardId: request.standardId,
            requestId: request.id,
            className: request.standard.className,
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
            standardId: request.standardId,
            requestId: request.id,
            className: request.standard.className,
            error: error.message,
          });
        }
      }

      if (requestsToUpdate.length > 0) {
        await manager.save(
          RequestToChangeLecturerInfoInStandardEntity,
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
      standardId: string;
      requestId: string;
      className: string;
      error: string;
    }>;
  }> {
    const results = {
      success: 0,
      failed: 0,
      errors: [] as Array<{
        standardId: string;
        requestId: string;
        className: string;
        error: string;
      }>,
    };

    return await this.dataSource.transaction(async (manager) => {
      const ids = new Set(dto.data.map((s) => s.id));
      const requests = await manager.find(
        RequestToChangeLecturerInfoInStandardEntity,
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
            educationApproved: true,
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

      const requestsToUpdate: RequestToChangeLecturerInfoInStandardEntity[] =
        [];
      for (const request of requests) {
        const requestDto = dto.data.find((s) => s.id === request.id);
        if (
          requestDto?.facultyApproved === false &&
          requestDto?.trainingApproved === true
        ) {
          results.failed++;
          results.errors.push({
            standardId: request.standardId,
            requestId: request.id,
            className: request.standard.className,
            error:
              'Không thể duyệt khi khoa chưa duyệt trước đó. Vui lòng kiểm tra lại danh sách yêu cầu thay đổi thông tin giảng viên',
          });
          continue;
        }
        if (
          !isAdmin &&
          request.standard?.facultyDepartmentId &&
          !permission.scope.includes(request.standard.facultyDepartmentId)
        ) {
          results.failed++;
          results.errors.push({
            standardId: request.standardId,
            requestId: request.id,
            className: request.standard.className,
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
            standardId: request.standardId,
            requestId: request.id,
            className: request.standard.className,
            error: error.message,
          });
        }
      }

      if (requestsToUpdate.length > 0) {
        await manager.save(
          RequestToChangeLecturerInfoInStandardEntity,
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
      standardId: string;
      requestId: string;
      className: string;
      error: string;
    }>;
  }> {
    const results = {
      success: 0,
      failed: 0,
      errors: [] as Array<{
        standardId: string;
        requestId: string;
        className: string;
        error: string;
      }>,
    };

    return await this.dataSource.transaction(async (manager) => {
      const ids = new Set(dto.data.map((s) => s.id));
      const requests = await manager.find(
        RequestToChangeLecturerInfoInStandardEntity,
        {
          where: {
            id: In(Array.from(ids)),
            isPublished: false,
            facultyApproved: true,
            trainingApproved: true,
            educationApproved: false,
          },
          select: {
            id: true,
            isPublished: true,
            facultyApproved: true,
            trainingApproved: true,
            educationApproved: true,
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

      const requestsToUpdate: RequestToChangeLecturerInfoInStandardEntity[] =
        [];
      for (const request of requests) {
        const requestDto = dto.data.find((s) => s.id === request.id);
        if (
          requestDto?.trainingApproved === false &&
          requestDto?.educationApproved === true
        ) {
          results.failed++;
          results.errors.push({
            standardId: request.standardId,
            requestId: request.id,
            className: request.standard.className,
            error:
              'Không thể bỏ duyệt khi đào tạo chưa duyệt trước đó. Vui lòng kiểm tra lại danh sách yêu cầu thay đổi thông tin giảng viên',
          });
          continue;
        }
        if (
          !isAdmin &&
          request.standard?.facultyDepartmentId &&
          !permission.scope.includes(request.standard.facultyDepartmentId)
        ) {
          results.failed++;
          results.errors.push({
            standardId: request.standardId,
            requestId: request.id,
            className: request.standard.className,
            error:
              'Không có quyền truy cập yêu cầu thay đổi thông tin giảng viên này',
          });
          continue;
        }
        try {
          request.facultyApproved = true;
          request.trainingApproved = requestDto?.trainingApproved === true;
          request.educationApproved = requestDto?.educationApproved === true;
          request.notes = requestDto?.notes || request.notes;
          requestsToUpdate.push(request);
          results.success++;
        } catch (error: any) {
          results.failed++;
          results.errors.push({
            standardId: request.standardId,
            requestId: request.id,
            className: request.standard.className,
            error: error.message,
          });
        }
      }

      if (requestsToUpdate.length > 0) {
        await manager.save(
          RequestToChangeLecturerInfoInStandardEntity,
          requestsToUpdate,
        );
      }

      return results;
    });
  }

  // === PUBLISH FUNCTIONALITY ===

  async publish() {
    const queryRunner =
      this.standardRepository.manager.connection.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // Lấy tất cả các yêu cầu đã được bộ giáo dục duyệt và chưa ban hành
      const approvedRequests = await this.requestRepository.find({
        where: {
          educationApproved: true,
          isPublished: false,
        },
        relations: {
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

      this.logger.log(
        `Bắt đầu ban hành ${approvedRequests.length || 0} yêu cầu`,
      );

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
        lecturerAssignment: any;
      }[] = [];
      const timetableUpdates: {
        className: string;
        semester: string;
        academicYearId: string;
        newLecturerName: string;
      }[] = [];
      const requestIds: string[] = [];

      for (const request of approvedRequests) {
        if (!request.standard) {
          this.logger.warn(`Request ${request.id} không có thông tin standard`);
          continue;
        }

        // Parse lecturerName mới và gán ID giảng viên
        const lecturerAssignment = assignLecturers(
          request.newLecturerName,
          userMap,
          visitingLecturerMap,
          request.standard.educationalSystem || undefined,
        );

        // Chuẩn bị update cho standard
        standardUpdates.push({
          id: request.standardId,
          newLecturerName: request.newLecturerName,
          lecturerAssignment,
        });

        // Chuẩn bị update cho timetable
        if (request.standard.academicYearId) {
          timetableUpdates.push({
            className: request.standard.className,
            semester: request.standard.semester,
            academicYearId: request.standard.academicYearId,
            newLecturerName: request.newLecturerName,
          });
        }

        requestIds.push(request.id);
      }

      // Batch update standards với cả lecturer assignment
      if (standardUpdates.length > 0) {
        for (const update of standardUpdates) {
          const {
            firstLecturerId,
            secondLecturerId,
            firstVisitingLecturerId,
            secondVisitingLecturerId,
            isFirstVisitingLecturer,
            isSecondVisitingLecturer,
          } = update.lecturerAssignment;

          await queryRunner.query(
            `
            UPDATE tbl_standards 
            SET lecturer_name = $1,
                first_lecturer_id = $2,
                second_lecturer_id = $3,
                first_visiting_lecturer_id = $4,
                second_visiting_lecturer_id = $5,
                is_first_visiting_lecturer = $6,
                is_second_visiting_lecturer = $7,
                updated_at = NOW()
            WHERE id = $8
          `,
            [
              update.newLecturerName.replace(/'/g, "''"),
              firstLecturerId || null,
              secondLecturerId || null,
              firstVisitingLecturerId || null,
              secondVisitingLecturerId || null,
              isFirstVisitingLecturer,
              isSecondVisitingLecturer,
              update.id,
            ],
          );
        }

        this.logger.log(
          `Đã cập nhật ${standardUpdates.length} bản ghi trong bảng standards với thông tin giảng viên`,
        );
      }

      // Batch update timetables - group theo conditions để optimize
      const timetableGroups = new Map<string, typeof timetableUpdates>();
      for (const update of timetableUpdates) {
        const key = `${update.className}|${update.semester}|${update.academicYearId}`;
        if (!timetableGroups.has(key)) {
          timetableGroups.set(key, []);
        }
        timetableGroups.get(key)!.push(update);
      }

      let timetableUpdateCount = 0;
      for (const [key, updates] of timetableGroups) {
        const [className, semester, academicYearId] = key.split('|');
        // Lấy lecturerName từ update đầu tiên trong group (vì cùng điều kiện thì cùng lecturerName)
        const newLecturerName = updates[0].newLecturerName;

        const result = await queryRunner.query(
          `
          UPDATE tbl_timetables 
          SET lecturer_name = $1, updated_at = NOW()
          WHERE class_name = $2 AND semester = $3 AND academic_year_id = $4
        `,
          [newLecturerName, className, semester, academicYearId],
        );

        timetableUpdateCount += result.affectedRows || 0;
      }

      this.logger.log(
        `Đã cập nhật ${timetableUpdateCount || 0} bản ghi trong bảng timetables`,
      );

      // Batch update requests để đánh dấu đã publish
      if (requestIds.length > 0) {
        const requestIdsList = requestIds.map((id) => `'${id}'`).join(',');
        await queryRunner.query(`
          UPDATE tbl_request_to_change_lecturer_info_in_standard 
          SET is_published = true, updated_at = NOW()
          WHERE id IN (${requestIdsList})
        `);

        this.logger.log(
          `Đã đánh dấu ${requestIds.length || 0} yêu cầu là đã ban hành`,
        );
      }

      await queryRunner.commitTransaction();

      const result = {
        message: `Đã ban hành thành công ${requestIds.length || 0} yêu cầu`,
        publishedCount: requestIds.length,
        totalRequests: approvedRequests.length,
        standardsUpdated: standardUpdates.length,
        timetablesUpdated: timetableUpdateCount,
        lecturersParsed: standardUpdates.length,
      };

      this.logger.log(
        `Ban hành hoàn tất: ${requestIds.length || 0}/${approvedRequests.length || 0} yêu cầu, ` +
          `${standardUpdates.length || 0} standards với giảng viên đã được parse, ${timetableUpdateCount || 0} timetables đã được cập nhật`,
      );

      return result;
    } catch (error) {
      await queryRunner.rollbackTransaction();
      this.logger.error(
        'Lỗi ban hành yêu cầu thay đổi thông tin giảng viên',
        error,
      );
      throw new BadRequestException(
        'Không thể ban hành yêu cầu thay đổi thông tin giảng viên',
      );
    } finally {
      await queryRunner.release();
    }
  }
}
