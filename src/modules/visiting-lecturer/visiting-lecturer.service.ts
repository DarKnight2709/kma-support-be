import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AcademicCredentialsEntity } from 'src/database/entities/academic-credentials.entity';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { SubjectEntity } from 'src/database/entities/subject.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { BatchApprovalActionDto } from 'src/shared/dto/ApprovalActionDto.dto';
import {
  isNameMatch,
  normalizeLecturerName,
  parseLecturerNames,
} from 'src/shared/utils/utils';
import { DataSource, ILike, In, QueryFailedError, Repository } from 'typeorm';
import {
  CreateVisitingLecturerDto,
  QueryVisitingLecturerDto,
  QueryVisitingLecturerStatsWithPaginationDto,
  RejectionActionVisitingLecturerDto,
  UpdateVisitingLecturerDto,
} from './visiting-lecturer.dto';

@Injectable()
export class VisitingLecturerService {
  private readonly logger = new Logger(VisitingLecturerService.name);

  constructor(
    @InjectRepository(VisitingLecturerEntity)
    private readonly visitingLecturerRepository: Repository<VisitingLecturerEntity>,
    @InjectRepository(FacultyDepartmentEntity)
    private readonly facultyDepartmentRepository: Repository<FacultyDepartmentEntity>,
    @InjectRepository(SubjectEntity)
    private readonly subjectRepository: Repository<SubjectEntity>,
    @InjectRepository(AcademicCredentialsEntity)
    private readonly academicCredentialRepository: Repository<AcademicCredentialsEntity>,
    private readonly dataSource: DataSource,
  ) {}

  // Generate mã giảng viên mời dựa trên khoa
  // Tênkhoa + _ + GVM + _ + số thứ tự
  private async generateVisitingLecturerCode(
    facultyDepartmentId: string,
  ): Promise<string> {
    const facultyDepartment = await this.facultyDepartmentRepository.findOne({
      where: { id: facultyDepartmentId, isFaculty: true },
      select: { id: true, name: true },
    });

    if (!facultyDepartment) {
      throw new NotFoundException('Không tìm thấy khoa');
    }

    // Lấy tất cả giảng viên mời cùng khoa, sắp xếp theo tên tăng dần
    const existingLecturers = await this.visitingLecturerRepository.find({
      where: { facultyDepartmentId },
      order: { fullName: 'ASC' },
      select: { code: true, fullName: true },
    });

    // Tìm số thứ tự tiếp theo
    let nextNumber = 1;
    const departmentName = facultyDepartment.name;
    const prefix = `${departmentName}_GVM_`;

    // Kiểm tra các mã hiện có để tìm số thứ tự tiếp theo
    const existingCodes = existingLecturers
      .map((l) => l.code)
      .filter((code) => code && code.startsWith(prefix));

    if (existingCodes.length > 0) {
      // Extract số từ các mã hiện có
      const numbers = existingCodes
        .map((code) => {
          const suffix = code.substring(prefix.length);
          const num = parseInt(suffix, 10);
          return isNaN(num) ? 0 : num;
        })
        .filter((num) => num > 0)
        .sort((a, b) => b - a);

      if (numbers.length > 0) {
        nextNumber = numbers[0] + 1;
      }
    }

    // Tạo mã mới
    let newCode = `${prefix}${nextNumber}`;

    return newCode;
  }

  async create(
    createVisitingLecturerDto: CreateVisitingLecturerDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    if (
      !isAdmin &&
      !permission.scope.includes(createVisitingLecturerDto.facultyDepartmentId)
    ) {
      throw new ForbiddenException(
        'Bạn không có quyền thêm giảng viên mời ở khoa/phòng ban này',
      );
    }

    try {
      // Kiểm tra facultyDepartmentId có tồn tại không (bắt buộc thuộc khoa không phải phòng ban)
      const facultyDepartment = await this.facultyDepartmentRepository.findOne({
        where: {
          id: createVisitingLecturerDto.facultyDepartmentId,
          isFaculty: true,
        },
      });

      if (!facultyDepartment) {
        throw new NotFoundException('Không tìm thấy khoa');
      }

      // Kiểm tra academicCredentialId có tồn tại không
      const academicCredential =
        await this.academicCredentialRepository.findOne({
          where: { id: createVisitingLecturerDto.academicCredentialId },
        });

      if (!academicCredential) {
        throw new NotFoundException('Không tìm thấy học hàm/học vị');
      }

      // Kiểm tra subjectId có tồn tại và thuộc về khoa được chọn không
      const subject = await this.subjectRepository.findOne({
        where: {
          id: createVisitingLecturerDto.subjectId,
          facultyDepartmentId: createVisitingLecturerDto.facultyDepartmentId,
        },
      });

      if (!subject) {
        throw new BadRequestException(
          'Bộ môn không tồn tại hoặc không thuộc khoa được chọn',
        );
      }

      // Generate mã giảng viên mời tự động (bỏ qua code từ DTO nếu có)
      const generatedCode = await this.generateVisitingLecturerCode(
        createVisitingLecturerDto.facultyDepartmentId,
      );


      const visitingLecturer = this.visitingLecturerRepository.create({
        ...createVisitingLecturerDto,
        code: generatedCode,
      });

      const newVisitingLecturer =
        await this.visitingLecturerRepository.save(visitingLecturer);

      return newVisitingLecturer;
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof BadRequestException
      ) {
        throw error;
      }
      this.logger.error('Lỗi tạo giảng viên mời', error);
      if (error instanceof QueryFailedError) {
        throw new ConflictException(
          'Giảng viên mời đã tồn tại (mã giảng viên mời đã được sử dụng)',
        );
      }
      throw new BadRequestException('Không thể tạo giảng viên mời');
    }
  }

  async findAll(
    queryDto: QueryVisitingLecturerDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    const {
      page = 1,
      limit = 10,
      search,
      facultyDepartmentId,
      subjectId,
      academicCredentialId,
      gender,
      areTeaching,
      trainingApproved,
      facultyApproved,
      academyApproved,
      includeDeleted = false,
      standardClassName,
    } = queryDto;
    const skip = (page - 1) * limit;

    if (
      facultyDepartmentId &&
      !isAdmin &&
      !permission.scope.includes(facultyDepartmentId)
    ) {
      throw new ForbiddenException(
        'Bạn không có quyền thực hiện hành động này',
      );
    }

    try {
      const whereConditions: any = {
        subjectId: subjectId || undefined,
        facultyDepartmentId: !isAdmin ? In(permission.scope) : undefined,
        academicCredentialId: academicCredentialId || undefined,
        gender: gender || undefined,
        areTeaching: areTeaching !== undefined ? areTeaching : undefined,
        trainingApproved:
          trainingApproved !== undefined ? trainingApproved : undefined,
        facultyApproved:
          facultyApproved !== undefined ? facultyApproved : undefined,
        academyApproved:
          academyApproved !== undefined ? academyApproved : undefined,
      };

      if (facultyDepartmentId) {
        whereConditions.facultyDepartmentId = facultyDepartmentId;
      }

      // Lọc theo lecturerName từ Standard nếu có
      if (
        standardClassName &&
        standardClassName.trim().toLowerCase() !== 'giảng viên mời'
      ) {
        const ids =
          await this.findVisitingLecturerIdsByLecturerName(standardClassName);
        if (ids.length === 0) {
          return {
            data: [],
            meta: { page, limit, total: 0, totalPages: 0 },
          };
        }
        (whereConditions as any).id = In(ids);
      }

      const [data, total] = await this.visitingLecturerRepository.findAndCount({
        where: [
          {
            ...whereConditions,
            fullName: search ? ILike(`%${search || ''}%`) : undefined,
          },
          {
            ...whereConditions,
            code: search ? ILike(`%${search || ''}%`) : undefined,
          },
        ].filter((condition) => {
          if (!search) {
            const { fullName, code, ...rest } = condition;
            return Object.keys(rest).length > 0 ? rest : {};
          }
          return condition;
        }),
        skip,
        take: limit,
        order: {
          fullName: 'ASC',
        },
        withDeleted: includeDeleted,
        relations: {
          facultyDepartment: true,
          subject: true,
          academicCredential: true,
        },
        select: {
          id: true,
          fullName: true,
          code: true,
          email: true,
          phone: true,
          gender: true,
          createdAt: true,
          facultyDepartment: {
            id: true,
            name: true,
            code: true,
          },
          subject: {
            id: true,
            code: true,
            name: true,
          },
          academicCredential: {
            id: true,
            name: true,
          },
          areTeaching: true,
          trainingApproved: true,
          facultyApproved: true,
          academyApproved: true,
          notes: true,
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
      this.logger.error('Lỗi lấy danh sách giảng viên mời', error);
      throw new BadRequestException('Không thể lấy danh sách giảng viên mời');
    }
  }

  private async findVisitingLecturerIdsByLecturerName(
    lecturerName: string,
  ): Promise<string[]> {
    const names = new Set<string>();
    const parsed = parseLecturerNames(lecturerName);
    for (const p of parsed) if (p.isVisiting && p.name) names.add(p.name);
    if (names.size === 0) return [];

    const all = await this.visitingLecturerRepository.find({
      select: { id: true, fullName: true },
    });
    const ids: string[] = [];
    for (const v of all) {
      const nv = normalizeLecturerName(v.fullName);
      for (const name of names) {
        if (isNameMatch(name, nv) || isNameMatch(nv, name)) {
          ids.push(v.id);
          break;
        }
      }
    }
    return [...new Set(ids)];
  }

  async findOneWithPermission(
    id: string,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    try {
      const visitingLecturer = await this.visitingLecturerRepository.findOne({
        where: {
          id,
        },
        relations: {
          facultyDepartment: true,
          subject: true,
          academicCredential: true,
        },
      });

      if (!visitingLecturer) {
        throw new NotFoundException('Không tìm thấy giảng viên mời');
      }

      if (!isAdmin && permission) {
        if (!permission.scope.includes(visitingLecturer.facultyDepartmentId)) {
          throw new ForbiddenException(
            'Không có quyền truy cập giảng viên mời này',
          );
        }
      }

      return visitingLecturer;
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      if (error instanceof ForbiddenException) {
        throw error;
      }
      this.logger.error('Lỗi lấy thông tin giảng viên mời', error);
      throw new BadRequestException('Không thể lấy thông tin giảng viên mời');
    }
  }

  private async findOne(id: string, includeDeleted = false) {
    try {
      const visitingLecturer = await this.visitingLecturerRepository.findOne({
        where: {
          id,
        },
        withDeleted: includeDeleted,
        relations: {
          facultyDepartment: true,
          subject: true,
          academicCredential: true,
        },
      });

      if (!visitingLecturer) {
        throw new NotFoundException('Không tìm thấy giảng viên mời');
      }

      return visitingLecturer;
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      this.logger.error('Lỗi lấy thông tin giảng viên mời', error);
      throw new BadRequestException('Không thể lấy thông tin giảng viên mời');
    }
  }

  async update(
    id: string,
    updateVisitingLecturerDto: UpdateVisitingLecturerDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    try {
      const visitingLecturer = await this.visitingLecturerRepository.findOne({
        where: { id },
      });

      if (!visitingLecturer) {
        throw new NotFoundException('Không tìm thấy giảng viên mời');
      }

      if (
        !isAdmin &&
        !permission.scope.includes(visitingLecturer.facultyDepartmentId)
      ) {
        throw new ForbiddenException(
          'Không có quyền truy cập giảng viên mời này',
        );
      }

      const { facultyDepartmentId, subjectId, academicCredentialId, ...rest } =
        updateVisitingLecturerDto;

      /** =========================
       *  Kiểm tra facultyDepartmentId
       * ========================= */
      if (
        facultyDepartmentId &&
        facultyDepartmentId !== visitingLecturer.facultyDepartmentId
      ) {
        if (!isAdmin && !permission.scope.includes(facultyDepartmentId)) {
          throw new ForbiddenException(
            'Không có quyền gán giảng viên mời cho khoa này',
          );
        }

        const facultyDepartment =
          await this.facultyDepartmentRepository.findOne({
            where: { id: facultyDepartmentId },
            select: { id: true, isFaculty: true },
          });
        if (!facultyDepartment)
          throw new NotFoundException('Không tìm thấy phòng ban/khoa');

        visitingLecturer.facultyDepartmentId = facultyDepartment.id;

        if (!subjectId)
          throw new BadRequestException(
            'Giảng viên mời thuộc khoa phải chọn bộ môn',
          );

        const subject = await this.subjectRepository.findOne({
          where: { id: subjectId, facultyDepartmentId },
          select: { id: true },
        });
        if (!subject)
          throw new BadRequestException(
            'Bộ môn không tồn tại hoặc không thuộc khoa được chọn',
          );

        visitingLecturer.subjectId = subject.id;
      }

      /** =========================
       *  Kiểm tra academicCredentialId
       * ========================= */
      if (academicCredentialId) {
        const academicCredential =
          await this.academicCredentialRepository.findOne({
            where: { id: academicCredentialId },
            select: { id: true },
          });
        if (!academicCredential)
          throw new NotFoundException('Không tìm thấy học hàm/học vị');

        visitingLecturer.academicCredentialId = academicCredential.id;
      }

      /** =========================
       *  Gán các field còn lại
       * ========================= */
      Object.assign(visitingLecturer, rest);

      return await this.visitingLecturerRepository.save(visitingLecturer);
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof BadRequestException ||
        error instanceof ForbiddenException
      )
        throw error;

      this.logger.error('Lỗi cập nhật giảng viên mời', error);
      if (error instanceof QueryFailedError) {
        throw new ConflictException(
          'Giảng viên mời đã tồn tại (mã giảng viên mời đã được sử dụng)',
        );
      }
      throw new BadRequestException('Không thể cập nhật giảng viên mời');
    }
  }

  async hardRemove(
    id: string,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    try {
      const visitingLecturer = await this.findOne(id, true);

      if (
        !isAdmin &&
        !permission.scope.includes(visitingLecturer.facultyDepartmentId)
      ) {
        throw new ForbiddenException(
          'Không có quyền truy cập giảng viên mời này',
        );
      }

      await this.visitingLecturerRepository.remove(visitingLecturer);

      return { id };
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof ForbiddenException
      ) {
        throw error;
      }
      this.logger.error('Lỗi xóa vĩnh viễn giảng viên mời', error);
      throw new BadRequestException('Không thể xóa vĩnh viễn giảng viên mời');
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
      visitingLecturerId: string;
      fullName: string;
      error: string;
    }>;
  }> {
    const results = {
      success: 0,
      failed: 0,
      errors: [] as Array<{
        visitingLecturerId: string;
        fullName: string;
        error: string;
      }>,
    };

    return await this.dataSource.transaction(async (manager) => {
      const ids = new Set(dto.data.map((s) => s.id));
      const visitingLecturers = await manager.find(VisitingLecturerEntity, {
        where: {
          id: In(Array.from(ids)),
          facultyApproved: false,
          trainingApproved: false,
          academyApproved: false,
        },
        select: {
          id: true,
          facultyApproved: true,
          trainingApproved: true,
          academyApproved: true,
          facultyDepartmentId: true,
          notes: true,
        },
      });

      if (visitingLecturers.length === 0) {
        throw new NotFoundException('Không tìm thấy giảng viên mời nào');
      }

      if (visitingLecturers.length !== ids.size) {
        throw new BadRequestException(
          'Danh sách ID giảng viên mời không hợp lệ',
        );
      }

      const visitingLecturersToUpdate: VisitingLecturerEntity[] = [];
      for (const visitingLecturer of visitingLecturers) {
        const visitingLecturerDto = dto.data.find(
          (s) => s.id === visitingLecturer.id,
        );
        if (
          !isAdmin &&
          !permission.scope.includes(visitingLecturer.facultyDepartmentId)
        ) {
          results.failed++;
          results.errors.push({
            visitingLecturerId: visitingLecturer.id,
            fullName: visitingLecturer.fullName,
            error: 'Không có quyền truy cập giảng viên mời này',
          });
          continue;
        }
        try {
          visitingLecturer.facultyApproved = true;
          visitingLecturer.notes = '';
          visitingLecturersToUpdate.push(visitingLecturer);
          results.success++;
        } catch (error: any) {
          results.failed++;
          results.errors.push({
            visitingLecturerId: visitingLecturer.id,
            fullName: visitingLecturer.fullName,
            error: error.message,
          });
        }
      }

      if (visitingLecturersToUpdate.length > 0) {
        await manager.save(VisitingLecturerEntity, visitingLecturersToUpdate);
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
      visitingLecturerId: string;
      fullName: string;
      error: string;
    }>;
  }> {
    const results = {
      success: 0,
      failed: 0,
      errors: [] as Array<{
        visitingLecturerId: string;
        fullName: string;
        error: string;
      }>,
    };

    return await this.dataSource.transaction(async (manager) => {
      const ids = new Set(dto.data.map((s) => s.id));
      const visitingLecturers = await manager.find(VisitingLecturerEntity, {
        where: {
          id: In(Array.from(ids)),
          facultyApproved: true,
          trainingApproved: false,
        },
        select: {
          id: true,
          facultyApproved: true,
          facultyDepartmentId: true,
          trainingApproved: true,
          academyApproved: true,
          notes: true,
        },
      });

      if (visitingLecturers.length === 0) {
        throw new NotFoundException('Không tìm thấy giảng viên mời nào');
      }

      if (visitingLecturers.length !== ids.size) {
        throw new BadRequestException(
          'Danh sách ID giảng viên mời không hợp lệ',
        );
      }

      const visitingLecturersToUpdate: VisitingLecturerEntity[] = [];
      for (const visitingLecturer of visitingLecturers) {
        const visitingLecturerDto = dto.data.find(
          (s) => s.id === visitingLecturer.id,
        );
        if (
          visitingLecturerDto?.facultyApproved === false &&
          visitingLecturerDto?.trainingApproved === true
        ) {
          results.failed++;
          results.errors.push({
            visitingLecturerId: visitingLecturer.id,
            fullName: visitingLecturer.fullName,
            error:
              'Không thể duyệt khi khoa chưa duyệt trước đó. Vui lòng kiểm tra lại danh sách giảng viên mời',
          });
          continue;
        }
        if (
          !isAdmin &&
          !permission.scope.includes(visitingLecturer.facultyDepartmentId)
        ) {
          results.failed++;
          results.errors.push({
            visitingLecturerId: visitingLecturer.id,
            fullName: visitingLecturer.fullName,
            error: 'Không có quyền truy cập giảng viên mời này',
          });
          continue;
        }
        try {
          visitingLecturer.facultyApproved =
            visitingLecturerDto?.facultyApproved === true;
          visitingLecturer.trainingApproved =
            visitingLecturerDto?.trainingApproved === true;
          visitingLecturer.notes =
            visitingLecturerDto?.trainingApproved === true
              ? ''
              : visitingLecturerDto?.notes || '';
          visitingLecturersToUpdate.push(visitingLecturer);
          results.success++;
        } catch (error: any) {
          results.failed++;
          results.errors.push({
            visitingLecturerId: visitingLecturer.id,
            fullName: visitingLecturer.fullName,
            error: error.message,
          });
        }
      }

      if (visitingLecturersToUpdate.length > 0) {
        await manager.save(VisitingLecturerEntity, visitingLecturersToUpdate);
      }

      return results;
    });
  }

  // Văn phòng có thể bỏ duyệt đào tạo khi đào tạo đã duyệt trước đó
  async batchAcademyApprove(
    dto: BatchApprovalActionDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ): Promise<{
    success: number;
    failed: number;
    errors: Array<{
      visitingLecturerId: string;
      fullName: string;
      error: string;
    }>;
  }> {
    const results = {
      success: 0,
      failed: 0,
      errors: [] as Array<{
        visitingLecturerId: string;
        fullName: string;
        error: string;
      }>,
    };

    return await this.dataSource.transaction(async (manager) => {
      const ids = new Set(dto.data.map((s) => s.id));
      const visitingLecturers = await manager.find(VisitingLecturerEntity, {
        where: {
          id: In(Array.from(ids)),
          facultyApproved: true,
          trainingApproved: true,
          academyApproved: false,
        },
        select: {
          id: true,
          facultyApproved: true,
          trainingApproved: true,
          academyApproved: true,
          facultyDepartmentId: true,
          notes: true,
        },
      });

      if (visitingLecturers.length === 0) {
        throw new NotFoundException(
          'Không tìm thấy giảng viên mời nào hoặc giảng viên mời chưa được đào tạo duyệt trước đó',
        );
      }

      if (visitingLecturers.length !== ids.size) {
        throw new BadRequestException(
          'Danh sách giảng viên mời không hợp lệ. Chỉ có thể bỏ duyệt khi đào tạo đã duyệt trước đó. Vui lòng kiểm tra lại danh sách giảng viên mời',
        );
      }

      const visitingLecturersToUpdate: VisitingLecturerEntity[] = [];
      for (const visitingLecturer of visitingLecturers) {
        const visitingLecturerDto = dto.data.find(
          (s) => s.id === visitingLecturer.id,
        );
        if (
          visitingLecturerDto?.trainingApproved === false &&
          visitingLecturerDto?.academyApproved === true
        ) {
          results.failed++;
          results.errors.push({
            visitingLecturerId: visitingLecturer.id,
            fullName: visitingLecturer.fullName,
            error:
              'Không thể duyệt khi đào tạo chưa duyệt trước đó. Vui lòng kiểm tra lại danh sách giảng viên mời',
          });
          continue;
        }
        if (
          !isAdmin &&
          !permission.scope.includes(visitingLecturer.facultyDepartmentId)
        ) {
          results.failed++;
          results.errors.push({
            visitingLecturerId: visitingLecturer.id,
            fullName: visitingLecturer.fullName,
            error: 'Không có quyền truy cập giảng viên mời này',
          });
          continue;
        }
        try {
          visitingLecturer.facultyApproved = true;
          visitingLecturer.trainingApproved =
            visitingLecturerDto?.trainingApproved === true;
          visitingLecturer.academyApproved =
            visitingLecturerDto?.academyApproved === true;
          visitingLecturer.notes =
            visitingLecturerDto?.academyApproved === true
              ? ''
              : visitingLecturerDto?.notes || '';
          visitingLecturersToUpdate.push(visitingLecturer);
          results.success++;
        } catch (error: any) {
          results.failed++;
          results.errors.push({
            visitingLecturerId: visitingLecturer.id,
            fullName: visitingLecturer.fullName,
            error: error.message,
          });
        }
      }

      if (visitingLecturersToUpdate.length > 0) {
        await manager.save(VisitingLecturerEntity, visitingLecturersToUpdate);
      }

      return results;
    });
  }

  async facultyApprove(
    id: string,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    try {
      const visitingLecturer = await this.visitingLecturerRepository.findOne({
        where: { id },
      });

      if (!visitingLecturer) {
        throw new NotFoundException('Không tìm thấy giảng viên mời');
      }

      if (
        !isAdmin &&
        !permission.scope.includes(visitingLecturer.facultyDepartmentId)
      ) {
        throw new ForbiddenException(
          'Không có quyền truy cập giảng viên mời này',
        );
      }

      // Khoa có thể duyệt bất cứ lúc nào
      visitingLecturer.facultyApproved = true;
      visitingLecturer.notes = '';

      await this.visitingLecturerRepository.save(visitingLecturer);

      this.logger.log(`Khoa đã duyệt giảng viên mời ${id}`);
      return { message: 'Khoa đã duyệt thành công', id };
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof ForbiddenException
      ) {
        throw error;
      }
      this.logger.error('Lỗi khi khoa duyệt giảng viên mời', error);
      throw new BadRequestException('Không thể thực hiện duyệt');
    }
  }

  async trainingApprove(
    id: string,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    try {
      const visitingLecturer = await this.visitingLecturerRepository.findOne({
        where: { id },
      });

      if (!visitingLecturer) {
        throw new NotFoundException('Không tìm thấy giảng viên mời');
      }

      if (
        !isAdmin &&
        !permission.scope.includes(visitingLecturer.facultyDepartmentId)
      ) {
        throw new ForbiddenException(
          'Không có quyền truy cập giảng viên mời này',
        );
      }

      // Chỉ được duyệt khi khoa đã duyệt
      if (!visitingLecturer.facultyApproved) {
        throw new BadRequestException(
          'Chỉ có thể duyệt khi khoa đã duyệt trước đó',
        );
      }

      visitingLecturer.trainingApproved = true;

      visitingLecturer.notes = '';

      await this.visitingLecturerRepository.save(visitingLecturer);

      this.logger.log(`Đào tạo đã duyệt giảng viên mời ${id}`);
      return { message: 'Đào tạo đã duyệt thành công', id };
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof BadRequestException ||
        error instanceof ForbiddenException
      ) {
        throw error;
      }
      this.logger.error('Lỗi khi đào tạo duyệt giảng viên mời', error);
      throw new BadRequestException('Không thể thực hiện duyệt');
    }
  }

  async trainingRejectFaculty(
    id: string,
    rejectionDto: RejectionActionVisitingLecturerDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    try {
      const visitingLecturer = await this.visitingLecturerRepository.findOne({
        where: { id },
      });

      if (!visitingLecturer) {
        throw new NotFoundException('Không tìm thấy giảng viên mời');
      }

      if (
        !isAdmin &&
        !permission.scope.includes(visitingLecturer.facultyDepartmentId)
      ) {
        throw new ForbiddenException(
          'Không có quyền truy cập giảng viên mời này',
        );
      }

      // Chỉ có thể bỏ duyệt khi Khoa đã được duyệt
      if (!visitingLecturer.facultyApproved) {
        throw new BadRequestException(
          'Không thể bỏ duyệt vì Khoa chưa được duyệt',
        );
      }

      // Đào tạo bỏ duyệt của Khoa
      visitingLecturer.facultyApproved = false;
      // Khi bỏ duyệt Khoa thì reset tất cả các cấp sau
      visitingLecturer.trainingApproved = false;

      // Update notes with rejection reason
      visitingLecturer.notes = rejectionDto.notes;

      await this.visitingLecturerRepository.save(visitingLecturer);

      this.logger.log(`Đào tạo đã bỏ duyệt Khoa cho giảng viên mời ${id}`);
      return { message: 'Đào tạo đã bỏ duyệt Khoa', id };
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof BadRequestException ||
        error instanceof ForbiddenException
      ) {
        throw error;
      }
      this.logger.error('Lỗi khi đào tạo bỏ duyệt Khoa', error);
      throw new BadRequestException('Không thể thực hiện bỏ duyệt');
    }
  }

  async academyApprove(
    id: string,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    try {
      const visitingLecturer = await this.visitingLecturerRepository.findOne({
        where: { id },
      });

      if (!visitingLecturer) {
        throw new NotFoundException('Không tìm thấy giảng viên mời');
      }

      if (
        !isAdmin &&
        !permission.scope.includes(visitingLecturer.facultyDepartmentId)
      ) {
        throw new ForbiddenException(
          'Không có quyền truy cập giảng viên mời này',
        );
      }

      // Chỉ được duyệt khi cả khoa và đào tạo đã duyệt
      if (!visitingLecturer.facultyApproved) {
        throw new BadRequestException(
          'Chỉ có thể duyệt khi khoa đã duyệt trước đó',
        );
      }
      if (!visitingLecturer.trainingApproved) {
        throw new BadRequestException(
          'Chỉ có thể duyệt khi đào tạo đã duyệt trước đó',
        );
      }

      visitingLecturer.academyApproved = true;

      visitingLecturer.notes = '';

      await this.visitingLecturerRepository.save(visitingLecturer);

      this.logger.log(`Học viện đã duyệt giảng viên mời ${id}`);
      return { message: 'Học viện đã duyệt thành công', id };
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof BadRequestException ||
        error instanceof ForbiddenException
      ) {
        throw error;
      }
      this.logger.error('Lỗi khi học viện duyệt giảng viên mời', error);
      throw new BadRequestException('Không thể thực hiện duyệt');
    }
  }

  async academyRejectTraining(
    id: string,
    rejectionDto: RejectionActionVisitingLecturerDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    try {
      const visitingLecturer = await this.visitingLecturerRepository.findOne({
        where: { id },
      });

      if (!visitingLecturer) {
        throw new NotFoundException('Không tìm thấy giảng viên mời');
      }

      if (
        !isAdmin &&
        !permission.scope.includes(visitingLecturer.facultyDepartmentId)
      ) {
        throw new ForbiddenException(
          'Không có quyền truy cập giảng viên mời này',
        );
      }

      // Chỉ có thể bỏ duyệt khi Đào tạo đã được duyệt
      if (!visitingLecturer.trainingApproved) {
        throw new BadRequestException(
          'Không thể bỏ duyệt vì Đào tạo chưa được duyệt',
        );
      }

      // Học viện bỏ duyệt của Đào tạo
      visitingLecturer.trainingApproved = false;
      // Khi bỏ duyệt Đào tạo thì cũng reset duyệt của Học viện
      visitingLecturer.academyApproved = false;

      // Update notes with rejection reason
      visitingLecturer.notes = rejectionDto.notes;

      await this.visitingLecturerRepository.save(visitingLecturer);

      this.logger.log(`Học viện đã bỏ duyệt Đào tạo cho giảng viên mời ${id}`);
      return { message: 'Học viện đã bỏ duyệt Đào tạo', id };
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof BadRequestException ||
        error instanceof ForbiddenException
      ) {
        throw error;
      }
      this.logger.error('Lỗi khi học viện bỏ duyệt Đào tạo', error);
      throw new BadRequestException('Không thể thực hiện bỏ duyệt');
    }
  }

  async academyReject(
    id: string,
    rejectionDto: RejectionActionVisitingLecturerDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    try {
      const visitingLecturer = await this.visitingLecturerRepository.findOne({
        where: { id },
      });

      if (!visitingLecturer) {
        throw new NotFoundException('Không tìm thấy giảng viên mời');
      }

      if (
        !isAdmin &&
        !permission.scope.includes(visitingLecturer.facultyDepartmentId)
      ) {
        throw new ForbiddenException(
          'Không có quyền truy cập giảng viên mời này',
        );
      }

      visitingLecturer.facultyApproved = false;
      visitingLecturer.trainingApproved = false;
      visitingLecturer.academyApproved = false;

      visitingLecturer.notes = rejectionDto.notes;

      await this.visitingLecturerRepository.save(visitingLecturer);

      this.logger.log(`Học viện đã bỏ duyệt giảng viên mời ${id}`);
      return { message: 'Học viện đã bỏ duyệt giảng viên mời', id };
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof BadRequestException ||
        error instanceof ForbiddenException
      ) {
        throw error;
      }
      this.logger.error('Lỗi khi học viện bỏ duyệt giảng viên mời', error);
      throw new BadRequestException('Không thể thực hiện bỏ duyệt');
    }
  }

  async getClassStatsByVisitingLecturer(
    queryDto: QueryVisitingLecturerStatsWithPaginationDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    if (
      queryDto.facultyDepartmentId &&
      !isAdmin &&
      !permission.scope.includes(queryDto.facultyDepartmentId)
    ) {
      throw new ForbiddenException(
        'Bạn không có quyền thực hiện hành động này',
      );
    }

    try {
      const { page = 1, limit = 10, search, ...filters } = queryDto;
      const skip = (page - 1) * limit;

      // Build base query
      const baseQuery = this.visitingLecturerRepository
        .createQueryBuilder('lecturer')
        .leftJoinAndSelect('lecturer.facultyDepartment', 'facultyDepartment');

      // Apply base filters
      if (search) {
        baseQuery.andWhere('lecturer.full_name ILIKE :search', {
          search: `%${search}%`,
        });
      }
      if (filters.visitingLecturerId) {
        baseQuery.andWhere('lecturer.id = :visitingLecturerId', {
          visitingLecturerId: filters.visitingLecturerId,
        });
      }
      if (!isAdmin) {
        baseQuery.andWhere(
          'lecturer.faculty_department_id IN (:...facultyDepartmentIds)',
          {
            facultyDepartmentIds: filters.facultyDepartmentId
              ? [filters.facultyDepartmentId]
              : permission.scope,
          },
        );
      } else {
        if (filters.facultyDepartmentId) {
          baseQuery.andWhere(
            'lecturer.faculty_department_id = :facultyDepartmentId',
            {
              facultyDepartmentId: filters.facultyDepartmentId,
            },
          );
        }
      }

      // Build WHERE conditions cho visiting standards (sử dụng tên column database)
      const whereParams: any = {};
      const filterConditions: string[] = [];

      if (filters.academicYearId) {
        filterConditions.push('academic_year_id = :academicYearId');
        whereParams.academicYearId = filters.academicYearId;
      }
      if (filters.semester) {
        filterConditions.push('semester = :semester');
        whereParams.semester = filters.semester;
      }
      if (filters.educationalSystemId) {
        filterConditions.push('educational_system_id = :educationalSystemId');
        whereParams.educationalSystemId = filters.educationalSystemId;
      }

      const filterWhereClause =
        filterConditions.length > 0
          ? `AND ${filterConditions.join(' AND ')}`
          : '';

      // Build WHERE cho year total (chỉ theo năm học, không có semester và educationalSystemId)
      const yearFilterConditions: string[] = [];
      if (filters.academicYearId) {
        yearFilterConditions.push('academic_year_id = :academicYearId');
      }
      const yearFilterWhereClause =
        yearFilterConditions.length > 0
          ? `AND ${yearFilterConditions.join(' AND ')}`
          : '';

      // Điều kiện lecturer phải có ít nhất 1 visiting standard match filter
      baseQuery.andWhere(
        `(EXISTS (
          SELECT 1 FROM tbl_standards vs1 
          WHERE vs1.first_visiting_lecturer_id = lecturer.id 
          ${filterWhereClause.replace(/(\w+) =/g, 'vs1.$1 =')}
        ) OR EXISTS (
          SELECT 1 FROM tbl_standards vs2 
          WHERE vs2.second_visiting_lecturer_id = lecturer.id 
          ${filterWhereClause.replace(/(\w+) =/g, 'vs2.$1 =')}
        ))`,
        whereParams,
      );

      // Subquery để tính tổng số tiết theo filter
      const totalStandardHoursSubquery = `(
        COALESCE((
          SELECT SUM(CAST(vs1.standard_hours AS DECIMAL))
          FROM tbl_standards vs1
          WHERE vs1.first_visiting_lecturer_id = lecturer.id
          ${filterWhereClause.replace(/(\w+) =/g, 'vs1.$1 =')}
        ), 0) +
        COALESCE((
          SELECT SUM(CAST(vs2.standard_hours AS DECIMAL))
          FROM tbl_standards vs2
          WHERE vs2.second_visiting_lecturer_id = lecturer.id
          ${filterWhereClause.replace(/(\w+) =/g, 'vs2.$1 =')}
        ), 0)
      )`;

      // Build WHERE cho projects cả năm (chỉ theo năm học)
      const projectYearFilterConditions: string[] = [];
      if (filters.academicYearId) {
        projectYearFilterConditions.push('academic_year_id = :academicYearId');
      }
      const projectYearFilterWhereClause =
        projectYearFilterConditions.length > 0
          ? `AND ${projectYearFilterConditions.join(' AND ')}`
          : '';

      // Subquery để tính tổng số tiết cả năm (standards + projects)
      const totalStandardHoursInYearSubquery = `(
        COALESCE((
          SELECT SUM(CAST(vs1.standard_hours AS DECIMAL))
          FROM tbl_standards vs1
          WHERE vs1.first_visiting_lecturer_id = lecturer.id
          ${yearFilterWhereClause.replace(/(\w+) =/g, 'vs1.$1 =')}
        ), 0) +
        COALESCE((
          SELECT SUM(CAST(vs2.standard_hours AS DECIMAL))
          FROM tbl_standards vs2
          WHERE vs2.second_visiting_lecturer_id = lecturer.id
          ${yearFilterWhereClause.replace(/(\w+) =/g, 'vs2.$1 =')}
        ), 0) +
        COALESCE((
          SELECT SUM(
            CASE 
              WHEN (p1.first_lecturer_id IS NOT NULL OR p1.first_visiting_lecturer_id IS NOT NULL)
                  AND (p1.second_lecturer_id IS NOT NULL OR p1.second_visiting_lecturer_id IS NOT NULL)
              THEN ROUND(
                CASE 
                  WHEN es1.education_levels = 'Đồ án' AND es1.tuitions = 'Cao học'
                  THEN 35 * 0.6
                  ELSE 25 * 0.6
                END
              )
              ELSE 
                CASE 
                  WHEN es1.education_levels = 'Đồ án' AND es1.tuitions = 'Cao học'
                  THEN 35
                  ELSE 25
                END
            END
          )
          FROM tbl_projects p1
          LEFT JOIN tbl_educational_systems es1 ON p1.educational_system_id = es1.id
          WHERE p1.first_visiting_lecturer_id = lecturer.id
          ${projectYearFilterWhereClause.replace(/(\w+) =/g, 'p1.$1 =')}
        ), 0) +
        COALESCE((
          SELECT SUM(
            CASE 
              WHEN (p2.first_lecturer_id IS NOT NULL OR p2.first_visiting_lecturer_id IS NOT NULL)
                  AND (p2.second_lecturer_id IS NOT NULL OR p2.second_visiting_lecturer_id IS NOT NULL)
              THEN (
                CASE 
                  WHEN es2.education_levels = 'Đồ án' AND es2.tuitions = 'Cao học'
                  THEN 35
                  ELSE 25
                END
              ) - ROUND(
                CASE 
                  WHEN es2.education_levels = 'Đồ án' AND es2.tuitions = 'Cao học'
                  THEN 35 * 0.6
                  ELSE 25 * 0.6
                END
              )
              ELSE 
                CASE 
                  WHEN es2.education_levels = 'Đồ án' AND es2.tuitions = 'Cao học'
                  THEN 35
                  ELSE 25
                END
            END
          )
          FROM tbl_projects p2
          LEFT JOIN tbl_educational_systems es2 ON p2.educational_system_id = es2.id
          WHERE p2.second_visiting_lecturer_id = lecturer.id
          ${projectYearFilterWhereClause.replace(/(\w+) =/g, 'p2.$1 =')}
        ), 0)
      )`;

      const totalStandardHoursQuery = baseQuery.clone();

      // Add calculated fields
      baseQuery
        .addSelect(totalStandardHoursSubquery, 'total_standard_hours')
        .addSelect(
          totalStandardHoursInYearSubquery,
          'total_standard_hours_in_year',
        )
        .orderBy('total_standard_hours_in_year', 'DESC');

      // Clone query để count
      const countQuery = baseQuery.clone();
      const totalLecturers = await countQuery.getCount();

      const paginatedResults = await baseQuery
        .skip(skip)
        .take(limit)
        .getRawAndEntities();

      if (paginatedResults.entities.length === 0) {
        return {
          data: [],
          meta: {
            total: 0,
            page,
            limit,
            totalPages: 0,
            totalStandardHoursAllLecturers: 0,
          },
        };
      }

      const allLecturersRaw = await totalStandardHoursQuery
        .select(totalStandardHoursSubquery, 'total_standard_hours')
        .getRawMany();

      const totalStandardHoursAllLecturers = allLecturersRaw.reduce(
        (sum, row) => sum + (Number(row.total_standard_hours) || 0),
        0,
      );

      const lecturerIds = paginatedResults.entities.map((l) => l.id);

      // Query để lấy chi tiết visiting standards với LEFT JOIN và WHERE
      // Với TypeORM QueryBuilder, sử dụng camelCase cho entity properties
      const firstStandardsCondition =
        filterConditions.length > 0
          ? filterConditions
              .map((c) =>
                c
                  .replace('academic_year_id', 'firstStandards.academicYearId')
                  .replace('semester', 'firstStandards.semester')
                  .replace(
                    'educational_system_id',
                    'firstStandards.educationalSystemId',
                  )
                  .replace(':academicYearId', ':academicYearId')
                  .replace(':semester', ':semester')
                  .replace(':educationalSystemId', ':educationalSystemId'),
              )
              .join(' AND ')
          : '1=1';

      const secondStandardsCondition =
        filterConditions.length > 0
          ? filterConditions
              .map((c) =>
                c
                  .replace('academic_year_id', 'secondStandards.academicYearId')
                  .replace('semester', 'secondStandards.semester')
                  .replace(
                    'educational_system_id',
                    'secondStandards.educationalSystemId',
                  )
                  .replace(':academicYearId', ':academicYearId')
                  .replace(':semester', ':semester')
                  .replace(':educationalSystemId', ':educationalSystemId'),
              )
              .join(' AND ')
          : '1=1';

      const lecturersWithStandards = await this.visitingLecturerRepository
        .createQueryBuilder('lecturer')
        .leftJoinAndSelect('lecturer.facultyDepartment', 'facultyDepartment')
        .leftJoinAndSelect(
          'lecturer.firstVisitingStandards',
          'firstStandards',
          firstStandardsCondition,
        )
        .leftJoinAndSelect('firstStandards.course', 'firstCourse')
        .leftJoinAndSelect('firstStandards.academicYear', 'firstAcademicYear')
        .leftJoinAndSelect(
          'firstStandards.educationalSystem',
          'firstEducationalSystem',
        )
        .leftJoinAndSelect(
          'lecturer.secondVisitingStandards',
          'secondStandards',
          secondStandardsCondition,
        )
        .leftJoinAndSelect('secondStandards.course', 'secondCourse')
        .leftJoinAndSelect('secondStandards.academicYear', 'secondAcademicYear')
        .leftJoinAndSelect(
          'secondStandards.educationalSystem',
          'secondEducationalSystem',
        )
        .where('lecturer.id IN (:...lecturerIds)', { lecturerIds })
        .setParameters(whereParams)
        .getMany();

      // Map với calculated fields và sort theo thứ tự ban đầu
      const lecturersMap = new Map(
        lecturersWithStandards.map((l) => [l.id, l]),
      );
      const calculatedFieldsMap = new Map(
        paginatedResults.raw.map((raw, idx) => [
          paginatedResults.entities[idx].id,
          {
            totalStandardHours: Number(raw.total_standard_hours) || 0,
            totalStandardHoursInYear:
              Number(raw.total_standard_hours_in_year) || 0,
          },
        ]),
      );

      const finalData = lecturerIds
        .map((id) => {
          const lecturer = lecturersMap.get(id);
          const calculatedFields = calculatedFieldsMap.get(id);

          if (!lecturer || !calculatedFields) return null;

          return this.mapLecturer(lecturer, calculatedFields);
        })
        .filter((item) => item !== null);

      return {
        data: finalData,
        meta: {
          total: totalLecturers,
          page,
          limit,
          totalPages: Math.ceil(totalLecturers / limit),
          totalStandardHoursAllLecturers,
        },
      };
    } catch (error) {
      this.logger.error('Lỗi khi lấy thống kê lớp theo giảng viên mời', error);
      throw new BadRequestException(
        'Lỗi không xác định khi lấy thống kê lớp theo giảng viên mời',
      );
    }
  }

  private mapLecturer(
    lecturer: VisitingLecturerEntity,
    calculatedFields: {
      totalStandardHours: number;
      totalStandardHoursInYear: number;
    },
  ) {
    return {
      id: lecturer.id,
      fullName: lecturer.fullName,
      code: lecturer.code,
      email: lecturer.email,
      phone: lecturer.phone,
      gender: lecturer.gender,
      academyApproved: lecturer.academyApproved,
      facultyDepartment: lecturer?.facultyDepartment
        ? {
            id: lecturer.facultyDepartment.id,
            name: lecturer.facultyDepartment.name,
            code: lecturer.facultyDepartment.code,
          }
        : null,
      firstVisitingStandards: (lecturer.firstVisitingStandards || []).map(
        (std) => ({
          id: std.id,
          className: std.className,
          semester: std.semester,
          startDate: std.startDate,
          endDate: std.endDate,
          academicYear: std?.academicYear
            ? {
                id: std.academicYear.id,
                yearCode: std.academicYear.yearCode,
              }
            : null,
          course: std?.course
            ? {
                id: std.course.id,
                courseCode: std.course.courseCode,
                courseName: std.course.courseName,
                credits: std.course.credits,
                facultyDepartment: std.course.facultyDepartment
                  ? {
                      id: std.course.facultyDepartment.id,
                      name: std.course.facultyDepartment.name,
                      code: std.course.facultyDepartment.code,
                    }
                  : null,
              }
            : null,
          educationalSystem: std?.educationalSystem
            ? {
                id: std.educationalSystem.id,
                educationLevels: std.educationalSystem.educationLevels,
                tuitions: std.educationalSystem.tuitions,
              }
            : null,
          standardHours: std.standardHours,
        }),
      ),
      secondVisitingStandards: (lecturer.secondVisitingStandards || []).map(
        (std) => ({
          id: std.id,
          className: std.className,
          semester: std.semester,
          startDate: std.startDate,
          endDate: std.endDate,
          academicYear: std?.academicYear
            ? {
                id: std.academicYear.id,
                yearCode: std.academicYear.yearCode,
              }
            : null,
          course: std?.course
            ? {
                id: std.course.id,
                courseCode: std.course.courseCode,
                courseName: std.course.courseName,
                credits: std.course.credits,
                facultyDepartment: std.course.facultyDepartment
                  ? {
                      id: std.course.facultyDepartment.id,
                      name: std.course.facultyDepartment.name,
                      code: std.course.facultyDepartment.code,
                    }
                  : null,
              }
            : null,
          educationalSystem: std?.educationalSystem
            ? {
                id: std.educationalSystem.id,
                educationLevels: std.educationalSystem.educationLevels,
                tuitions: std.educationalSystem.tuitions,
              }
            : null,
          standardHours: std.standardHours,
        }),
      ),
      totalStandardHours: calculatedFields.totalStandardHours,
      totalStandardHoursInYear: calculatedFields.totalStandardHoursInYear,
    };
  }
}
