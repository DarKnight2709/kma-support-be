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
import { ProfessionalRankEntity } from 'src/database/entities/professional-rank.entity';
import { SubjectEntity } from 'src/database/entities/subject.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { VisitingLecturerQueryBuilder } from 'src/shared/builder-pattern/VisitingLecturerQueryBuilder';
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
    @InjectRepository(ProfessionalRankEntity)
    private readonly professionalRankRepository: Repository<ProfessionalRankEntity>,
    private readonly dataSource: DataSource,
  ) {}

  // Generate mã giảng viên mời dựa trên khoa
  async generateVisitingLecturerCode(
    facultyDepartmentId: string,
  ): Promise<string> {
    const facultyDepartment = await this.facultyDepartmentRepository.findOne({
      where: { id: facultyDepartmentId },
      select: { id: true, code: true },
    });

    if (!facultyDepartment) {
      throw new NotFoundException('Không tìm thấy khoa');
    }

    // Lấy tất cả giảng viên mời cùng khoa, sắp xếp theo tên tăng dần
    const existingLecturer = await this.visitingLecturerRepository.findOne({
      where: { facultyDepartmentId },
      order: { code: 'DESC' },
      select: { code: true, facultyDepartmentId: true, id: true },
    });

    // Extract the numeric part from the end of the code
    // Format: GVM_{facultyCode}_{number} (e.g., GVM_KH_MT_001)
    // Use last element of split to handle faculty codes with underscores
    const codeParts = existingLecturer?.code?.split('_') || [];
    const maxNumber =
      codeParts.length > 0 ? codeParts[codeParts.length - 1] : '0';
    const nextNumber = Number(maxNumber) + 1;

    const prefix = `GVM_${facultyDepartment.code}_`;

    // Tạo mã mới
    const newCode = `${prefix}${nextNumber.toString().padStart(3, '0')}`;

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

      // Kiểm tra professionalRankId có tồn tại không
      const professionalRank = await this.professionalRankRepository.findOne({
        where: { id: createVisitingLecturerDto.professionalRankId },
      });
      if (!professionalRank) {
        throw new NotFoundException('Không tìm thấy hạng chứ danh nghề nghiệp');
      }

      // Generate mã giảng viên mời tự động (bỏ qua code từ DTO nếu có)
      const generatedCode = await this.generateVisitingLecturerCode(
        createVisitingLecturerDto.facultyDepartmentId,
      );

      const visitingLecturer = this.visitingLecturerRepository.create({
        ...createVisitingLecturerDto,
        code: generatedCode,
        professionalRankId: createVisitingLecturerDto.professionalRankId,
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
      limit = 24,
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
          professionalRank: true,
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
          professionalRank: {
            id: true,
            name: true,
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
          professionalRank: true,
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
          professionalRank: true,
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

      const {
        facultyDepartmentId,
        subjectId,
        academicCredentialId,
        professionalRankId,
        ...rest
      } = updateVisitingLecturerDto;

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
        visitingLecturer.facultyDepartment = facultyDepartment;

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
        visitingLecturer.subject = subject;
      }

      /** =========================
       *  Kiểm tra professionalRankId
       * ========================= */
      if (professionalRankId) {
        const professionalRank = await this.professionalRankRepository.findOne({
          where: { id: professionalRankId },
          select: { id: true },
        });
        if (!professionalRank)
          throw new NotFoundException(
            'Không tìm thấy hạng chứ danh nghề nghiệp',
          );

        visitingLecturer.professionalRankId = professionalRank.id;
        visitingLecturer.professionalRank = professionalRank;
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
        visitingLecturer.academicCredential = academicCredential;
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

  async getClassStatsByVisitingLecturerRefactored(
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
      const { page = 1, limit = 24, search, ...filters } = queryDto;
      const skip = (page - 1) * limit;

      const newQueryBuilder = new VisitingLecturerQueryBuilder(
        this.dataSource,
        {
          ...filters,
          facultyDepartmentId: filters.facultyDepartmentId
            ? filters.facultyDepartmentId
            : !isAdmin
              ? permission.scope
              : undefined,
        },
      );

      const builder = newQueryBuilder
        .withStandards()
        .withTotalStandardHoursInYear()
        .withMinOneStandard()
        .withTotalStandardHours()
        .build();

      const [totalLecturers, paginatedResults] = await Promise.all([
        builder.clone().getCount(),
        builder.offset(skip).limit(limit).getRawMany(),
      ]);

      return {
        data: paginatedResults,
        meta: {
          total: totalLecturers,
          page,
          limit,
          totalPages: Math.ceil(totalLecturers / limit),
          totalStandardHoursAllLecturers: 0,
        },
      };
    } catch (error) {
      this.logger.error('Lỗi khi lấy danh sách thống kê giảng viên mời', error);
      throw new BadRequestException(
        'Lỗi không xác định khi lấy danh sách thống kê giảng viên mời',
      );
    }
  }
}
