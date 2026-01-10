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
import {
  QueryFilters,
  VisitingLecturerQueryBuilder,
} from 'src/shared/builder-pattern/VisitingLecturerQueryBuilder';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { BatchApprovalActionDto } from 'src/shared/dto/ApprovalActionDto.dto';
import {
  isNameMatch,
  normalizeLecturerName,
  parseLecturerNames,
  round2,
} from 'src/shared/utils/utils';
import { DataSource, In, QueryFailedError, Repository } from 'typeorm';
import {
  CreateVisitingLecturerDto,
  QueryVisitingLecturerDto,
  QueryVisitingLecturerStatisticsDto,
  QueryVisitingLecturerStatsWithPaginationDto,
  UpdateVisitingLecturerDto,
  VisitingLecturerStatisticsType,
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
      visitingLecturerIds,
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
      // Khởi tạo query builder
      const queryBuilder = this.visitingLecturerRepository
        .createQueryBuilder('visitingLecturer')
        .leftJoinAndSelect(
          'visitingLecturer.facultyDepartment',
          'facultyDepartment',
        )
        .leftJoinAndSelect('visitingLecturer.subject', 'subject')
        .leftJoinAndSelect(
          'visitingLecturer.academicCredential',
          'academicCredential',
        )
        .leftJoinAndSelect(
          'visitingLecturer.professionalRank',
          'professionalRank',
        )
        .select([
          'visitingLecturer.id',
          'visitingLecturer.fullName',
          'visitingLecturer.code',
          'visitingLecturer.email',
          'visitingLecturer.phone',
          'visitingLecturer.gender',
          'visitingLecturer.createdAt',
          'visitingLecturer.areTeaching',
          'visitingLecturer.trainingApproved',
          'visitingLecturer.facultyApproved',
          'visitingLecturer.academyApproved',
          'visitingLecturer.notes',
          'facultyDepartment.id',
          'facultyDepartment.name',
          'facultyDepartment.code',
          'subject.id',
          'subject.code',
          'subject.name',
          'academicCredential.id',
          'academicCredential.name',
          'professionalRank.id',
          'professionalRank.name',
        ]);

      // Thêm withDeleted nếu cần
      if (includeDeleted) {
        queryBuilder.withDeleted();
      }

      // Áp dụng các điều kiện where cơ bản
      if (!isAdmin) {
        queryBuilder.andWhere(
          'visitingLecturer.facultyDepartmentId IN (:...scope)',
          {
            scope: permission.scope,
          },
        );
      }

      if (facultyDepartmentId) {
        queryBuilder.andWhere(
          'visitingLecturer.facultyDepartmentId = :facultyDepartmentId',
          {
            facultyDepartmentId,
          },
        );
      }

      if (subjectId) {
        queryBuilder.andWhere('visitingLecturer.subjectId = :subjectId', {
          subjectId,
        });
      }

      if (academicCredentialId) {
        queryBuilder.andWhere(
          'visitingLecturer.academicCredentialId = :academicCredentialId',
          {
            academicCredentialId,
          },
        );
      }

      if (gender) {
        queryBuilder.andWhere('visitingLecturer.gender = :gender', { gender });
      }

      if (areTeaching !== undefined) {
        queryBuilder.andWhere('visitingLecturer.areTeaching = :areTeaching', {
          areTeaching,
        });
      }

      if (trainingApproved !== undefined) {
        queryBuilder.andWhere(
          'visitingLecturer.trainingApproved = :trainingApproved',
          {
            trainingApproved,
          },
        );
      }

      if (facultyApproved !== undefined) {
        queryBuilder.andWhere(
          'visitingLecturer.facultyApproved = :facultyApproved',
          {
            facultyApproved,
          },
        );
      }

      if (academyApproved !== undefined) {
        queryBuilder.andWhere(
          'visitingLecturer.academyApproved = :academyApproved',
          {
            academyApproved,
          },
        );
      }

      // Lọc theo lecturerName từ Standard nếu có
      if (
        standardClassName &&
        standardClassName.trim().toLowerCase() !== 'giảng viên mời' &&
        !standardClassName.trim().toLowerCase().includes('giảng viên mời') &&
        !standardClassName.trim().toLowerCase().includes('gvm')
      ) {
        const ids =
          await this.findVisitingLecturerIdsByLecturerName(standardClassName);
        if (ids.length === 0) {
          return {
            data: [],
            meta: { page, limit, total: 0, totalPages: 0 },
          };
        }
        queryBuilder.andWhere('visitingLecturer.id IN (:...standardIds)', {
          standardIds: ids,
        });
      }

      // Áp dụng search với OR conditions
      if (search) {
        queryBuilder.andWhere(
          '(LOWER(visitingLecturer.fullName) LIKE LOWER(:search) OR LOWER(visitingLecturer.code) LIKE LOWER(:search))',
          { search: `%${search}%` },
        );
      }

      // Lọc theo visitingLecturerIds
      if (visitingLecturerIds && visitingLecturerIds.length > 0) {
        console.log(
          '🚀 ~ VisitingLecturerService ~ findAll ~ visitingLecturerIds:',
          visitingLecturerIds,
        );
        queryBuilder.addSelect(
          `CASE WHEN visitingLecturer.id IN (:...visitingLecturerIds) THEN 0 ELSE 1 END`,
          'priority',
        );
        queryBuilder.setParameter('visitingLecturerIds', visitingLecturerIds);

        // Sắp xếp theo priority trước, sau đó mới đến fullName
        queryBuilder.orderBy('priority', 'ASC');
        queryBuilder.addOrderBy('visitingLecturer.fullName', 'ASC');
      } else {
        // Nếu không có visitingLecturerIds, chỉ sắp xếp theo fullName
        queryBuilder.orderBy('visitingLecturer.fullName', 'ASC');
      }

      // Đếm tổng số
      const total = await queryBuilder.getCount();

      // Áp dụng pagination
      queryBuilder.skip(skip).take(limit);

      // Lấy dữ liệu
      const data = await queryBuilder.getMany();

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

      if (visitingLecturer.academyApproved) {
        throw new BadRequestException(
          'Giảng viên mời đã được duyệt bởi Học viện. Không thể cập nhật',
        );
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

  /**
   * API thống kê giảng viên mời với nhiều loại thống kê khác nhau
   * Sử dụng VisitingLecturerQueryBuilder để xây dựng query
   */
  async getStatistics(
    queryDto: QueryVisitingLecturerStatisticsDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    // Kiểm tra quyền truy cập
    // if (
    //   queryDto.facultyDepartmentId &&
    //   !isAdmin &&
    //   !permission.scope.includes(queryDto.facultyDepartmentId)
    // ) {
    //   throw new ForbiddenException(
    //     'Bạn không có quyền thực hiện hành động này',
    //   );
    // }

    try {
      const { type, ...filters } = queryDto;

      // Xác định facultyDepartmentId dựa trên quyền
      // const facultyDepartmentId = filters.facultyDepartmentId
      //   ? filters.facultyDepartmentId
      //   : !isAdmin
      //     ? permission.scope
      //     : undefined;

      // Tạo base filters cho VisitingLecturerQueryBuilder
      const baseFilters = {
        academicYearId: filters.academicYearId,
        semester: filters.semester,
        educationalSystemId: filters.educationalSystemId,
        projectBatch: filters.projectBatch,
        facultyDepartmentId: filters.facultyDepartmentId,
        visitingLecturerId: filters.visitingLecturerId,
        isMilitary: filters.isMilitary,
        isRetired: filters.isRetired,
        withContractNumber: filters.withContractNumber,
      };

      switch (type) {
        case VisitingLecturerStatisticsType.BY_FACULTY_DEPARTMENT:
          return await this.getStatisticsByFacultyDepartment(baseFilters);

        case VisitingLecturerStatisticsType.BY_FACULTY_DEPARTMENT_PROJECTS:
          return await this.getStatisticsByFacultyDepartmentProjects(
            baseFilters,
          );

        case VisitingLecturerStatisticsType.BY_EDUCATIONAL_SYSTEM:
          return await this.getStatisticsByEducationalSystem(baseFilters);

        case VisitingLecturerStatisticsType.BY_EDUCATIONAL_SYSTEM_PROJECTS:
          return await this.getStatisticsByEducationalSystemProjects(
            baseFilters,
          );

        case VisitingLecturerStatisticsType.BY_VISITING_LECTURER:
          return await this.getStatisticsByVisitingLecturer(baseFilters);

        case VisitingLecturerStatisticsType.BY_VISITING_LECTURER_PROJECTS:
          return await this.getStatisticsByVisitingLecturerProjects(
            baseFilters,
          );

        case VisitingLecturerStatisticsType.BY_SEMESTER:
          return await this.getStatisticsBySemester(baseFilters);

        case VisitingLecturerStatisticsType.BY_PROJECT_BATCH:
          return await this.getStatisticsByProjectBatch(baseFilters);

        default:
          throw new BadRequestException('Invalid statistics type');
      }
    } catch (error) {
      if (
        error instanceof ForbiddenException ||
        error instanceof BadRequestException
      ) {
        throw error;
      }
      this.logger.error('Lỗi khi lấy thống kê giảng viên mời', error);
      throw new BadRequestException('Không thể lấy thống kê giảng viên mời');
    }
  }

  /**
   * Thống kê theo khoa/phòng ban - sử dụng builder để lấy danh sách giảng viên theo khoa
   */
  private async getStatisticsByFacultyDepartment(
    filters: QueryFilters & { withContractNumber?: boolean },
  ) {
    // Lấy danh sách giảng viên với thông tin khoa
    const queryBuilder = new VisitingLecturerQueryBuilder(
      this.dataSource,
      filters,
    );

    const builder = queryBuilder
      .withMinOneStandard()
      .withTotalStandardHours()
      .withStandardsGroupByEducationalSystem()
      .build();

    const lecturers = await builder.getRawMany();

    // Nhóm theo khoa
    const facultyMap = new Map<
      string,
      {
        facultyDepartmentId: string;
        facultyDepartmentName: string;
        facultyDepartmentCode: string;
        totalLecturers: number;
        totalStandardHours: number;
        totalMoney: number;
        lecturers: any[];
      }
    >();

    for (const lecturer of lecturers) {
      const facultyId = lecturer.facultyDepartment?.id;
      if (!facultyId) continue;

      if (!facultyMap.has(facultyId)) {
        facultyMap.set(facultyId, {
          facultyDepartmentId: facultyId,
          facultyDepartmentName: lecturer.facultyDepartment?.name || '',
          facultyDepartmentCode: lecturer.facultyDepartment?.code || '',
          totalLecturers: 0,
          totalStandardHours: 0,
          totalMoney: 0,
          lecturers: [],
        });
      }

      const faculty = facultyMap.get(facultyId)!;
      faculty.totalLecturers++;
      faculty.totalStandardHours += parseFloat(
        lecturer.totalStandardHours || '0',
      );
      faculty.lecturers.push(lecturer);

      for (const es of lecturer.educationalSystems) {
        faculty.totalMoney += parseFloat(es?.totalMoney || '0');
      }
    }

    const data = Array.from(facultyMap.values()).sort((a, b) =>
      a.facultyDepartmentName.localeCompare(b.facultyDepartmentName),
    );

    // Tính tổng
    const summary = {
      totalFacultyDepartments: data.length,
      totalLecturers: data.reduce((acc, item) => acc + item.totalLecturers, 0),
      totalStandardHours: data.reduce(
        (acc, item) => acc + item.totalStandardHours,
        0,
      ),
      totalMoney: data.reduce((acc, item) => acc + item.totalMoney, 0),
    };

    return {
      type: VisitingLecturerStatisticsType.BY_FACULTY_DEPARTMENT,
      data,
      summary,
    };
  }

  /**
   * Thống kê theo khoa/phòng ban - sử dụng builder để lấy danh sách giảng viên theo khoa cho projects
   */
  private async getStatisticsByFacultyDepartmentProjects(
    filters: QueryFilters & { withContractNumber?: boolean },
  ) {
    // Lấy danh sách giảng viên với thông tin khoa
    const queryBuilder = new VisitingLecturerQueryBuilder(
      this.dataSource,
      filters,
    );

    const builder = queryBuilder
      .withMinOneProject()
      .withTotalProjectHours()
      .withProjectsGroupByEducationalSystem()
      .build();

    const lecturers = await builder.getRawMany();

    // Nhóm theo khoa
    const facultyMap = new Map<
      string,
      {
        facultyDepartmentId: string;
        facultyDepartmentName: string;
        facultyDepartmentCode: string;
        totalLecturers: number;
        totalProjectHours: number;
        totalMoney: number;
        lecturers: any[];
      }
    >();

    for (const lecturer of lecturers) {
      const facultyId = lecturer.facultyDepartment?.id;
      if (!facultyId) continue;

      if (!facultyMap.has(facultyId)) {
        facultyMap.set(facultyId, {
          facultyDepartmentId: facultyId,
          facultyDepartmentName: lecturer.facultyDepartment?.name || '',
          facultyDepartmentCode: lecturer.facultyDepartment?.code || '',
          totalLecturers: 0,
          totalProjectHours: 0,
          totalMoney: 0,
          lecturers: [],
        });
      }

      const faculty = facultyMap.get(facultyId)!;
      faculty.totalLecturers++;
      faculty.totalProjectHours += parseFloat(
        lecturer.totalProjectHours || '0',
      );
      faculty.lecturers.push(lecturer);

      for (const es of lecturer.educationalSystems) {
        faculty.totalMoney += parseFloat(es?.totalMoney || '0');
      }
    }

    const data = Array.from(facultyMap.values()).sort((a, b) =>
      a.facultyDepartmentName.localeCompare(b.facultyDepartmentName),
    );

    // Tính tổng
    const summary = {
      totalFacultyDepartments: data.length,
      totalLecturers: data.reduce((acc, item) => acc + item.totalLecturers, 0),
      totalProjectHours: data.reduce(
        (acc, item) => acc + item.totalProjectHours,
        0,
      ),
      totalMoney: data.reduce((acc, item) => acc + item.totalMoney, 0),
    };

    return {
      type: VisitingLecturerStatisticsType.BY_FACULTY_DEPARTMENT_PROJECTS,
      data,
      summary,
    };
  }

  /**
   * Thống kê theo hệ đào tạo - sử dụng builder với groupByEducationalSystem
   */
  private async getStatisticsByEducationalSystem(
    filters: QueryFilters & { withContractNumber?: boolean },
  ) {
    const queryBuilder = new VisitingLecturerQueryBuilder(
      this.dataSource,
      filters,
    );

    const builder = queryBuilder
      .withMinOneStandard()
      .withStandardsGroupByEducationalSystem()
      .withTotalStandardHours()
      .build();

    const lecturers = await builder.getRawMany();

    // Nhóm theo hệ đào tạo
    const educationalSystemMap = new Map<
      string,
      {
        educationalSystemId: string;
        educationLevels: string;
        studentCategory: string;
        tuitions: string;
        totalLecturers: number;
        totalStandardHours: number;
        totalMoney: number;
        lecturers: any[];
      }
    >();

    for (const lecturer of lecturers) {
      for (const es of lecturer.educationalSystems) {
        const educationalSystemId = es?.educationalSystemId;
        if (!educationalSystemId) continue;

        if (!educationalSystemMap.has(educationalSystemId)) {
          educationalSystemMap.set(educationalSystemId, {
            educationalSystemId: educationalSystemId,
            educationLevels: es?.educationLevels || '',
            studentCategory: es?.studentCategory || '',
            tuitions: es?.tuitions || '',
            totalLecturers: 0,
            totalStandardHours: 0,
            totalMoney: 0,
            lecturers: [],
          });
        }

        const educationalSystem =
          educationalSystemMap.get(educationalSystemId)!;
        educationalSystem.totalLecturers++;
        educationalSystem.totalStandardHours = round2(
          educationalSystem.totalStandardHours +
            parseFloat(es?.totalStandardHours || '0'),
        );
        educationalSystem.totalMoney = round2(
          educationalSystem.totalMoney + parseFloat(es?.totalMoney || '0'),
        );
        educationalSystem.lecturers.push(lecturer);
      }
    }

    const data = Array.from(educationalSystemMap.values()).sort(
      (a, b) => a.totalMoney - b.totalMoney,
    );

    // Tính tổng
    const summary = {
      totalLecturers: lecturers.length,
      totalStandardHours: round2(
        lecturers.reduce(
          (acc, item) => acc + parseFloat(item.totalStandardHours || '0'),
          0,
        ),
      ),
    };

    return {
      type: VisitingLecturerStatisticsType.BY_EDUCATIONAL_SYSTEM,
      data,
      summary,
    };
  }

  /**
   * Thống kê theo hệ đào tạo - sử dụng builder với groupByEducationalSystem cho projects
   */
  private async getStatisticsByEducationalSystemProjects(
    filters: QueryFilters & { withContractNumber?: boolean },
  ) {
    const queryBuilder = new VisitingLecturerQueryBuilder(
      this.dataSource,
      filters,
    );

    const builder = queryBuilder
      .withMinOneProject()
      .withProjectsGroupByEducationalSystem()
      .withTotalProjectHours()
      .build();

    const lecturers = await builder.getRawMany();
    console.log(
      '🚀 ~ VisitingLecturerService ~ getStatisticsByEducationalSystemProjects ~ lecturers:',
      JSON.stringify(lecturers, null, 2),
    );

    // Nhóm theo hệ đào tạo
    const educationalSystemMap = new Map<
      string,
      {
        educationalSystemId: string;
        educationLevels: string;
        studentCategory: string;
        tuitions: string;
        totalLecturers: number;
        totalProjectHours: number;
        totalMoney: number;
        lecturers: any[];
      }
    >();

    for (const lecturer of lecturers) {
      for (const es of lecturer.educationalSystems) {
        const educationalSystemId = es?.educationalSystemId;
        if (!educationalSystemId) continue;

        if (!educationalSystemMap.has(educationalSystemId)) {
          educationalSystemMap.set(educationalSystemId, {
            educationalSystemId: educationalSystemId,
            educationLevels: es?.educationLevels || '',
            studentCategory: es?.studentCategory || '',
            tuitions: es?.tuitions || '',
            totalLecturers: 0,
            totalProjectHours: 0,
            totalMoney: 0,
            lecturers: [],
          });
        }

        const educationalSystem =
          educationalSystemMap.get(educationalSystemId)!;
        educationalSystem.totalLecturers++;
        educationalSystem.totalProjectHours = round2(
          educationalSystem.totalProjectHours +
            parseFloat(es?.totalStandardHours || '0'),
        );
        educationalSystem.totalMoney = round2(
          educationalSystem.totalMoney + parseFloat(es?.totalMoney || '0'),
        );
        educationalSystem.lecturers.push(lecturer);
      }
    }

    const data = Array.from(educationalSystemMap.values()).sort(
      (a, b) => a.totalMoney - b.totalMoney,
    );

    // Tính tổng
    const summary = {
      totalLecturers: lecturers.length,
      totalProjectHours: round2(
        lecturers.reduce(
          (acc, item) => acc + parseFloat(item.totalProjectHours || '0'),
          0,
        ),
      ),
    };

    return {
      type: VisitingLecturerStatisticsType.BY_EDUCATIONAL_SYSTEM_PROJECTS,
      data,
      summary,
    };
  }

  /**
   * Thống kê chi tiết theo từng giảng viên mời - sử dụng builder
   */
  private async getStatisticsByVisitingLecturer(
    filters: QueryFilters & { withContractNumber?: boolean },
  ) {
    const builder = new VisitingLecturerQueryBuilder(this.dataSource, filters)
      .withMinOneStandard()
      .withTotalStandardHours()
      .withStandardsGroupByEducationalSystem()
      .build();

    const data = await builder.getRawMany();

    // Tính tổng
    const summary = {
      totalLecturers: data.length,
      totalStandardHours: round2(
        data.reduce(
          (acc, item) => acc + parseFloat(item.totalStandardHours || '0'),
          0,
        ),
      ),
      totalMoney: round2(
        data.reduce(
          (acc, item) =>
            acc +
            parseFloat(
              item.educationalSystems?.reduce(
                (acc: number, item: any) =>
                  acc + parseFloat(item.totalMoney || '0'),
                0,
              ) || '0',
            ),
          0,
        ),
      ),
    };

    return {
      type: VisitingLecturerStatisticsType.BY_VISITING_LECTURER,
      data,
      summary,
    };
  }

  /**
   * Thống kê chi tiết theo từng giảng viên mời - sử dụng builder cho projects
   */
  private async getStatisticsByVisitingLecturerProjects(
    filters: QueryFilters & { withContractNumber?: boolean },
  ) {
    const builder = new VisitingLecturerQueryBuilder(this.dataSource, filters)
      .withMinOneProject()
      .withTotalProjectHours()
      .withProjectsGroupByEducationalSystem()
      .build();

    const data = await builder.getRawMany();

    // Tính tổng
    const summary = {
      totalLecturers: data.length,
      totalProjectHours: round2(
        data.reduce(
          (acc, item) => acc + parseFloat(item.totalProjectHours || '0'),
          0,
        ),
      ),
      totalMoney: round2(
        data.reduce(
          (acc, item) =>
            acc +
            parseFloat(
              item.educationalSystems?.reduce(
                (acc: number, item: any) =>
                  acc + parseFloat(item.totalMoney || '0'),
                0,
              ) || '0',
            ),
          0,
        ),
      ),
    };

    return {
      type: VisitingLecturerStatisticsType.BY_VISITING_LECTURER_PROJECTS,
      data,
      summary,
    };
  }

  /**
   * Thống kê theo kỳ học - sử dụng builder với các kỳ khác nhau
   */
  private async getStatisticsBySemester(
    filters: QueryFilters & { withContractNumber?: boolean },
  ) {
    // Lấy danh sách các kỳ học từ enum KyHoc
    const builder = new VisitingLecturerQueryBuilder(this.dataSource, filters)
      .withMinOneStandard()
      .withTotalStandardHours()
      .withStandardsGroupBySemester()
      .build();

    const lecturers = await builder.getRawMany();

    const semesterMap = new Map<
      string,
      {
        semester: string;
        totalLecturers: number;
        totalStandardHours: number;
        totalMoney: number;
        lecturers: any[];
      }
    >();

    for (const lecturer of lecturers) {
      for (const s of lecturer.standardsBySemester) {
        const semesterName = s?.semester;
        if (!semesterName) continue;

        if (!semesterMap.has(semesterName)) {
          semesterMap.set(semesterName, {
            semester: semesterName,
            totalLecturers: 0,
            totalStandardHours: 0,
            totalMoney: 0,
            lecturers: [],
          });
        }

        const semester = semesterMap.get(semesterName)!;
        semester.totalLecturers++;
        semester.totalStandardHours = round2(
          semester.totalStandardHours +
            parseFloat(s?.totalStandardHours || '0'),
        );
        semester.totalMoney = round2(
          semester.totalMoney + parseFloat(s?.totalMoney || '0'),
        );
        semester.lecturers.push(lecturer);
      }
    }

    // Tính tổng
    const summary = {
      totalSemesters: semesterMap.size,
      totalLecturers: lecturers.length,
      totalStandardHours: round2(
        lecturers.reduce(
          (acc, item) => acc + parseFloat(item.totalStandardHours || '0'),
          0,
        ),
      ),
    };

    return {
      type: VisitingLecturerStatisticsType.BY_SEMESTER,
      data: Array.from(semesterMap.values()).sort((a, b) =>
        a.semester.localeCompare(b.semester),
      ),
      summary,
    };
  }

  /**
   * Thống kê theo đợt đồ án - sử dụng builder với các đợt đồ án khác nhau cho projects
   */
  private async getStatisticsByProjectBatch(
    filters: QueryFilters & { withContractNumber?: boolean },
  ) {
    // Lấy danh sách các đợt đồ án từ enum ProjectBatch
    const builder = new VisitingLecturerQueryBuilder(this.dataSource, filters)
      .withMinOneProject()
      .withTotalProjectHours()
      .withProjectsGroupByProjectBatch()
      .build();

    const lecturers = await builder.getRawMany();

    const projectBatchMap = new Map<
      string,
      {
        projectBatch: string;
        totalLecturers: number;
        totalProjectHours: number;
        totalMoney: number;
        lecturers: any[];
      }
    >();

    for (const lecturer of lecturers) {
      for (const s of lecturer.projectsByBatch) {
        const projectBatchName = s?.projectBatch;
        if (!projectBatchName) continue;

        if (!projectBatchMap.has(projectBatchName)) {
          projectBatchMap.set(projectBatchName, {
            projectBatch: projectBatchName,
            totalLecturers: 0,
            totalProjectHours: 0,
            totalMoney: 0,
            lecturers: [],
          });
        }

        const projectBatch = projectBatchMap.get(projectBatchName)!;
        projectBatch.totalLecturers++;
        projectBatch.totalProjectHours = round2(
          projectBatch.totalProjectHours +
            parseFloat(s?.totalProjectHours || '0'),
        );
        projectBatch.totalMoney = round2(
          projectBatch.totalMoney + parseFloat(s?.totalMoney || '0'),
        );
        projectBatch.lecturers.push(lecturer);
      }
    }

    // Tính tổng
    const summary = {
      totalProjectBatches: projectBatchMap.size,
      totalLecturers: lecturers.length,
      totalProjectHours: round2(
        lecturers.reduce(
          (acc, item) => acc + parseFloat(item.totalProjectHours || '0'),
          0,
        ),
      ),
    };

    return {
      type: VisitingLecturerStatisticsType.BY_PROJECT_BATCH,
      data: Array.from(projectBatchMap.values()).sort((a, b) =>
        a.projectBatch.localeCompare(b.projectBatch),
      ),
      summary,
    };
  }
}
