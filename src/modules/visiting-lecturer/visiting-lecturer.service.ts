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
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { BatchApprovalActionDto } from 'src/shared/dto/ApprovalActionDto.dto';
import {
  LecturerProjectsResult,
  LecturerStandardsResult,
  QueryFilters,
  VisitingLecturerQueryService,
} from 'src/shared/queries/visiting-lecturer-query';
import { isNameMatch, normalizeLecturerName, parseLecturerNames, round2 } from 'src/shared/utils/utils';
import { DataSource, Equal, In, LessThanOrEqual, MoreThanOrEqual, QueryFailedError, Repository } from 'typeorm';
import { ApprovalStatus } from '../../shared/enums/approval-status';
import { extractSemesterIds } from '../../shared/utils/extractSemesterIds';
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
  async generateVisitingLecturerCode(facultyDepartmentId: string): Promise<string> {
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
    const maxNumber = codeParts.length > 0 ? codeParts[codeParts.length - 1] : '0';
    const nextNumber = Number(maxNumber) + 1;

    const prefix = `GVM_${facultyDepartment.code}_`;

    // Tạo mã mới

    return `${prefix}${nextNumber.toString().padStart(3, '0')}`;
  }

  async create(
    createVisitingLecturerDto: CreateVisitingLecturerDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    const { facultyDepartmentId, academicCredentialId, subjectId, professionalRankId } = createVisitingLecturerDto;

    if (!isAdmin && !permission.scope.includes(facultyDepartmentId)) {
      throw new ForbiddenException('Bạn không có quyền thêm giảng viên mời ở khoa/phòng ban này');
    }

    const [facultyDepartment, academicCredential, subject, professionalRank] = await Promise.all([
      this.facultyDepartmentRepository.findOne({ where: { id: facultyDepartmentId, isFaculty: true } }),
      this.academicCredentialRepository.findOne({ where: { id: academicCredentialId } }),
      this.subjectRepository.findOne({ where: { id: subjectId, facultyDepartmentId } }),
      this.professionalRankRepository.findOne({ where: { id: professionalRankId } }),
    ]);

    if (!facultyDepartment) throw new NotFoundException('Không tìm thấy khoa');
    if (!academicCredential) throw new NotFoundException('Không tìm thấy học hàm/học vị');
    if (!subject) throw new BadRequestException('Bộ môn không tồn tại hoặc không thuộc khoa được chọn');
    if (!professionalRank) throw new NotFoundException('Không tìm thấy hạng chức danh nghề nghiệp');

    const generatedCode = await this.generateVisitingLecturerCode(facultyDepartmentId);

    try {
      const visitingLecturer = this.visitingLecturerRepository.create({
        ...createVisitingLecturerDto,
        code: generatedCode,
      });

      return await this.visitingLecturerRepository.save(visitingLecturer);
    } catch (error) {
      this.logger.error('Lỗi tạo giảng viên mời', error);
      if (error instanceof QueryFailedError) {
        throw new ConflictException('Giảng viên mời đã tồn tại (mã giảng viên mời đã được sử dụng)');
      }
      throw new BadRequestException('Không thể tạo giảng viên mời');
    }
  }

  async findAll(queryDto: QueryVisitingLecturerDto, permission: CurrentPermissionType, isAdmin: boolean) {
    const {
      page,
      limit,
      search,
      facultyDepartmentId,
      subjectId,
      academicCredentialId,
      gender,
      areTeaching,
      trainingApproved,
      facultyApproved,
      academyApproved,
      standardClassName,
      visitingLecturerIds,
    } = queryDto;
    const skip = (page - 1) * limit;

    if (facultyDepartmentId && !isAdmin && !permission.scope.includes(facultyDepartmentId)) {
      throw new ForbiddenException('Bạn không có quyền thực hiện hành động này');
    }

    try {
      // Khởi tạo query builder
      const queryBuilder = this.visitingLecturerRepository
        .createQueryBuilder('visitingLecturer')
        .leftJoinAndSelect('visitingLecturer.facultyDepartment', 'facultyDepartment')
        .leftJoinAndSelect('visitingLecturer.subject', 'subject')
        .leftJoinAndSelect('visitingLecturer.academicCredential', 'academicCredential')
        .leftJoinAndSelect('visitingLecturer.professionalRank', 'professionalRank')
        .select([
          'visitingLecturer.id',
          'visitingLecturer.fullName',
          'visitingLecturer.code',
          'visitingLecturer.academyCode',
          'visitingLecturer.email',
          'visitingLecturer.phone',
          'visitingLecturer.gender',
          'visitingLecturer.createdAt',
          'visitingLecturer.areTeaching',
          'visitingLecturer.approval',
          'visitingLecturer.approvalStatus',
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

      // Áp dụng các điều kiện where cơ bản
      if (!isAdmin) {
        queryBuilder.andWhere('visitingLecturer.facultyDepartmentId IN (:...scope)', {
          scope: permission.scope,
        });
      }

      if (facultyDepartmentId) {
        queryBuilder.andWhere('visitingLecturer.facultyDepartmentId = :facultyDepartmentId', {
          facultyDepartmentId,
        });
      }

      if (subjectId) {
        queryBuilder.andWhere('visitingLecturer.subjectId = :subjectId', {
          subjectId,
        });
      }

      if (academicCredentialId) {
        queryBuilder.andWhere('visitingLecturer.academicCredentialId = :academicCredentialId', {
          academicCredentialId,
        });
      }

      if (gender) {
        queryBuilder.andWhere('visitingLecturer.gender = :gender', { gender });
      }

      if (areTeaching !== undefined) {
        queryBuilder.andWhere('visitingLecturer.areTeaching = :areTeaching', {
          areTeaching,
        });
      }

      if (facultyApproved !== undefined) {
        queryBuilder.andWhere(`${facultyApproved ? 'visitingLecturer.approval = 1' : 'visitingLecturer.approval < 1'}`);
      }

      if (trainingApproved !== undefined) {
        queryBuilder.andWhere(
          `${trainingApproved ? 'visitingLecturer.approval = 2' : 'visitingLecturer.approval < 2'}`,
        );
      }

      if (academyApproved !== undefined) {
        queryBuilder.andWhere(`${academyApproved ? 'visitingLecturer.approval = 3' : 'visitingLecturer.approval < 3'}`);
      }

      // Lọc theo lecturerName từ Standard nếu có
      if (standardClassName && !standardClassName.trim().toLowerCase().includes('giảng viên mời')) {
        const ids = await this.findVisitingLecturerIdsByLecturerName(standardClassName);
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
        console.log('🚀 ~ VisitingLecturerService ~ findAll ~ visitingLecturerIds:', visitingLecturerIds);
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

  async findOneWithPermission(id: string, permission: CurrentPermissionType, isAdmin: boolean) {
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
        throw new ForbiddenException('Không có quyền truy cập giảng viên mời này');
      }
    }

    return visitingLecturer;
  }

  async update(
    id: string,
    updateVisitingLecturerDto: UpdateVisitingLecturerDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    const visitingLecturer = await this.visitingLecturerRepository.findOne({ where: { id } });

    if (!visitingLecturer) {
      throw new NotFoundException('Không tìm thấy giảng viên mời');
    }
    if (visitingLecturer.academyApproved) {
      throw new BadRequestException('Giảng viên mời đã được duyệt bởi Học viện. Không thể cập nhật');
    }
    if (!isAdmin && !permission.scope.includes(visitingLecturer.facultyDepartmentId)) {
      throw new ForbiddenException('Không có quyền truy cập giảng viên mời này');
    }

    const { facultyDepartmentId, subjectId, academicCredentialId, professionalRankId, ...rest } =
      updateVisitingLecturerDto;

    const isChangingDepartment = facultyDepartmentId && facultyDepartmentId !== visitingLecturer.facultyDepartmentId;

    if (isChangingDepartment && !isAdmin && !permission.scope.includes(facultyDepartmentId)) {
      throw new ForbiddenException('Không có quyền gán giảng viên mời cho khoa này');
    }
    if (isChangingDepartment && !subjectId) {
      throw new BadRequestException('Giảng viên mời thuộc khoa phải chọn bộ môn');
    }

    // Gom tất cả các query độc lập lại
    const [facultyDepartment, subject, professionalRank, academicCredential] = await Promise.all([
      isChangingDepartment
        ? this.facultyDepartmentRepository.findOne({
            where: { id: facultyDepartmentId },
            select: { id: true, isFaculty: true },
          })
        : Promise.resolve(null),
      isChangingDepartment
        ? this.subjectRepository.findOne({
            where: { id: subjectId, facultyDepartmentId },
            select: { id: true },
          })
        : Promise.resolve(null),
      professionalRankId
        ? this.professionalRankRepository.findOne({
            where: { id: professionalRankId },
            select: { id: true },
          })
        : Promise.resolve(null),
      academicCredentialId
        ? this.academicCredentialRepository.findOne({
            where: { id: academicCredentialId },
            select: { id: true },
          })
        : Promise.resolve(null),
    ]);

    if (isChangingDepartment) {
      if (!facultyDepartment) throw new NotFoundException('Không tìm thấy phòng ban/khoa');
      if (!subject) throw new BadRequestException('Bộ môn không tồn tại hoặc không thuộc khoa được chọn');
      visitingLecturer.facultyDepartmentId = facultyDepartment.id;
      visitingLecturer.subjectId = subject.id;
    }

    if (professionalRankId) {
      if (!professionalRank) throw new NotFoundException('Không tìm thấy hạng chứ danh nghề nghiệp');
      visitingLecturer.professionalRankId = professionalRank.id;
    }

    if (academicCredentialId) {
      if (!academicCredential) throw new NotFoundException('Không tìm thấy học hàm/học vị');
      visitingLecturer.academicCredentialId = academicCredential.id;
    }

    Object.assign(visitingLecturer, rest);

    try {
      return await this.visitingLecturerRepository.save(visitingLecturer);
    } catch (error) {
      this.logger.error('Lỗi cập nhật giảng viên mời', error);
      if (error instanceof QueryFailedError) {
        throw new ConflictException('Giảng viên mời đã tồn tại (mã giảng viên mời đã được sử dụng)');
      }
      throw new BadRequestException('Không thể cập nhật giảng viên mời');
    }
  }

  async hardRemove(id: string, permission: CurrentPermissionType, isAdmin: boolean) {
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

    if (!isAdmin && !permission.scope.includes(visitingLecturer.facultyDepartmentId)) {
      throw new ForbiddenException('Không có quyền truy cập giảng viên mời này');
    }
    try {
      await this.visitingLecturerRepository.remove(visitingLecturer);

      return { id };
    } catch (error) {
      this.logger.error('Lỗi xóa vĩnh viễn giảng viên mời', error);
      throw new BadRequestException('Không thể xóa vĩnh viễn giảng viên mời');
    }
  }

  // === APPROVAL WORKFLOW METHODS ===

  async batchFacultyApprove(
    dto: BatchApprovalActionDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const ids = dto.data.map((s) => s.id);

      const visitingLecturers = await manager.find(VisitingLecturerEntity, {
        where: {
          id: In(ids),
          approval: LessThanOrEqual(0),
        },
        select: {
          id: true,
          approval: true,
          facultyDepartmentId: true,
        },
      });

      if (visitingLecturers.length === 0) {
        throw new NotFoundException('Không tìm thấy giảng viên mời nào');
      }

      if (visitingLecturers.length !== new Set(ids).size) {
        throw new BadRequestException('Danh sách ID giảng viên mời không hợp lệ');
      }

      for (const visitingLecturer of visitingLecturers) {
        if (!isAdmin && !permission.scope.includes(visitingLecturer.facultyDepartmentId)) {
          throw new ForbiddenException(`Không có quyền truy cập giảng viên mời: ${visitingLecturer.id}`);
        }
      }

      await manager.update(
        VisitingLecturerEntity,
        { id: In(ids) },
        { approval: 1, approvalStatus: ApprovalStatus.APPROVED, notes: '' },
      );
    });
  }
  async batchTrainingApprove(
    dto: BatchApprovalActionDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const ids = dto.data.map((s) => s.id);

      const visitingLecturers = await manager.find(VisitingLecturerEntity, {
        where: {
          id: In(ids),
          approval: Equal(1),
        },
        select: {
          id: true,
          approval: true,
          facultyDepartmentId: true,
        },
      });

      if (visitingLecturers.length === 0) {
        throw new NotFoundException('Không tìm thấy giảng viên mời nào');
      }

      if (visitingLecturers.length !== new Set(ids).size) {
        throw new BadRequestException('Danh sách ID giảng viên mời không hợp lệ');
      }

      const dtoMap = new Map(dto.data.map((s) => [s.id, s]));

      for (const visitingLecturer of visitingLecturers) {
        if (!isAdmin && !permission.scope.includes(visitingLecturer.facultyDepartmentId)) {
          throw new ForbiddenException(`Không có quyền truy cập giảng viên mời: ${visitingLecturer.id}`);
        }
      }

      const visitingLecturersToUpdate: VisitingLecturerEntity[] = [];

      for (const visitingLecturer of visitingLecturers) {
        const visitingLecturerDto = dtoMap.get(visitingLecturer.id)!;

        if (visitingLecturerDto.isApprove === undefined) {
          throw new BadRequestException('Trạng thái duyệt không được để trống');
        }

        visitingLecturer.approval = visitingLecturerDto.isApprove ? 2 : 0;
        visitingLecturer.approvalStatus = visitingLecturerDto.isApprove
          ? ApprovalStatus.APPROVED
          : ApprovalStatus.REJECTED;
        visitingLecturer.notes = visitingLecturerDto.isApprove
          ? ''
          : visitingLecturerDto.notes || visitingLecturer.notes;

        visitingLecturersToUpdate.push(visitingLecturer);
      }

      await manager.save(VisitingLecturerEntity, visitingLecturersToUpdate);
    });
  }

  // Văn phòng có thể bỏ duyệt đào tạo khi đào tạo đã duyệt trước đó
  async batchAcademyApprove(dto: BatchApprovalActionDto, permission: CurrentPermissionType, isAdmin: boolean) {
    await this.dataSource.transaction(async (manager) => {
      const ids = dto.data.map((s) => s.id);

      const visitingLecturers = await manager.find(VisitingLecturerEntity, {
        where: {
          id: In(ids),
          approval: MoreThanOrEqual(2),
        },
        select: {
          id: true,
          approval: true,
          facultyDepartmentId: true,
        },
      });

      if (visitingLecturers.length === 0) {
        throw new NotFoundException('Không tìm thấy giảng viên mời nào');
      }

      if (visitingLecturers.length !== new Set(ids).size) {
        throw new BadRequestException('Danh sách ID giảng viên mời không hợp lệ');
      }

      const dtoMap = new Map(dto.data.map((s) => [s.id, s]));

      for (const visitingLecturer of visitingLecturers) {
        if (!isAdmin && !permission.scope.includes(visitingLecturer.facultyDepartmentId)) {
          throw new ForbiddenException(`Không có quyền truy cập giảng viên mời: ${visitingLecturer.id}`);
        }
      }

      const visitingLecturersToUpdate: VisitingLecturerEntity[] = [];

      for (const visitingLecturer of visitingLecturers) {
        const visitingLecturerDto = dtoMap.get(visitingLecturer.id)!;

        if (visitingLecturerDto.isApprove === undefined) {
          throw new BadRequestException('Trạng thái duyệt không được để trống');
        }

        visitingLecturer.approval = visitingLecturerDto.isApprove ? 3 : 1;
        visitingLecturer.approvalStatus = visitingLecturerDto.isApprove
          ? ApprovalStatus.APPROVED
          : ApprovalStatus.REJECTED;
        visitingLecturer.notes = visitingLecturerDto.isApprove
          ? ''
          : visitingLecturerDto.notes || visitingLecturer.notes;

        visitingLecturersToUpdate.push(visitingLecturer);
      }

      await manager.save(VisitingLecturerEntity, visitingLecturersToUpdate);
    });
  }

  async getClassStatsByVisitingLecturerRefactored(
    queryDto: QueryVisitingLecturerStatsWithPaginationDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    if (queryDto.facultyDepartmentId && !isAdmin && !permission.scope.includes(queryDto.facultyDepartmentId)) {
      throw new ForbiddenException('Bạn không có quyền thực hiện hành động này');
    }
    try {
      const { page, limit, search, ...filters } = queryDto;

      const { semesterIds } = queryDto.semesterId
        ? await extractSemesterIds(queryDto.semesterId, this.dataSource)
        : { semesterIds: [] };
      const service = new VisitingLecturerQueryService(this.dataSource);
      const { data: paginatedResults, total: totalLecturers } = await service.queryWithStandards(
        {
          ...filters,
          semesterId: queryDto.semesterId ? semesterIds : undefined,
          facultyDepartmentId: filters.facultyDepartmentId
            ? filters.facultyDepartmentId
            : !isAdmin
              ? permission.scope
              : undefined,
        },
        {
          includeDetail: true,
          includeTotalHoursInYear: true,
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
      this.logger.error('Lỗi khi lấy danh sách thống kê giảng viên mời', error);
      throw new BadRequestException('Lỗi không xác định khi lấy danh sách thống kê giảng viên mời');
    }
  }

  /**
   * API thống kê giảng viên mời với nhiều loại thống kê khác nhau
   * Sử dụng VisitingLecturerQueryBuilder để xây dựng query
   */
  async getStatistics(
    queryDto: QueryVisitingLecturerStatisticsDto,
    _permission: CurrentPermissionType,
    _isAdmin: boolean,
  ) {
    try {
      const { type, ...filters } = queryDto;

      const { semesterIds } = filters.semesterId
        ? await extractSemesterIds(filters.semesterId, this.dataSource)
        : { semesterIds: [] };

      const baseFilters = {
        academicYearId: filters.academicYearId,
        semesterId: semesterIds,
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
          return await this.getStatisticsByFacultyDepartmentProjects(baseFilters);

        case VisitingLecturerStatisticsType.BY_EDUCATIONAL_SYSTEM:
          return await this.getStatisticsByEducationalSystem(baseFilters);

        case VisitingLecturerStatisticsType.BY_EDUCATIONAL_SYSTEM_PROJECTS:
          return await this.getStatisticsByEducationalSystemProjects(baseFilters);

        case VisitingLecturerStatisticsType.BY_VISITING_LECTURER:
          return await this.getStatisticsByVisitingLecturer(baseFilters);

        case VisitingLecturerStatisticsType.BY_VISITING_LECTURER_PROJECTS:
          return await this.getStatisticsByVisitingLecturerProjects(baseFilters);

        case VisitingLecturerStatisticsType.BY_SEMESTER:
          return await this.getStatisticsBySemester(baseFilters);

        case VisitingLecturerStatisticsType.BY_PROJECT_BATCH:
          return await this.getStatisticsByProjectBatch(baseFilters);

        default:
          throw new BadRequestException('Invalid statistics type');
      }
    } catch (error) {
      if (error instanceof ForbiddenException || error instanceof BadRequestException) {
        throw error;
      }
      this.logger.error('Lỗi khi lấy thống kê giảng viên mời', error);
      throw new BadRequestException('Không thể lấy thống kê giảng viên mời');
    }
  }

  private async findVisitingLecturerIdsByLecturerName(lecturerName: string): Promise<string[]> {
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

  /**
   * Thống kê theo khoa/phòng ban - sử dụng builder để lấy danh sách giảng viên theo khoa
   */
  private async getStatisticsByFacultyDepartment(filters: QueryFilters & { withContractNumber?: boolean }) {
    // Lấy danh sách giảng viên với thông tin khoa
    const service = new VisitingLecturerQueryService(this.dataSource);
    const { data: lecturers } = await service.queryWithStandards(filters, {
      groupBy: 'educationalSystem',
      includeContractNumbers: filters.withContractNumber,
    });

    // Nhóm theo khoa
    const facultyMap = new Map<
      string,
      {
        facultyDepartmentId: string;
        facultyDepartmentName: string;
        facultyDepartmentCode: string;
        totalLecturers: number;
        totalStandardHours: number;
        totalGross: number;
        totalTax: number;
        totalNet: number;
        lecturers: LecturerStandardsResult[];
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
          totalGross: 0,
          totalTax: 0,
          totalNet: 0,
          lecturers: [],
        });
      }

      const faculty = facultyMap.get(facultyId)!;
      faculty.totalLecturers++;
      faculty.totalStandardHours += lecturer.totalStandardHours || 0;
      faculty.lecturers.push(lecturer);

      faculty.totalGross += lecturer.educationalSystem?.gross || 0;
      faculty.totalTax += lecturer.educationalSystem?.tax || 0;
      faculty.totalNet += lecturer.educationalSystem?.net || 0;
    }

    const data = Array.from(facultyMap.values()).sort((a, b) =>
      a.facultyDepartmentName.localeCompare(b.facultyDepartmentName),
    );

    // Tính tổng
    const summary = {
      totalFacultyDepartments: data.length,
      totalLecturers: data.reduce((acc, item) => acc + item.totalLecturers, 0),
      totalStandardHours: data.reduce((acc, item) => acc + item.totalStandardHours, 0),
      totalGross: data.reduce((acc, item) => acc + item.totalGross, 0),
      totalTax: data.reduce((acc, item) => acc + item.totalTax, 0),
      totalNet: data.reduce((acc, item) => acc + item.totalNet, 0),
    };

    return {
      type: VisitingLecturerStatisticsType.BY_FACULTY_DEPARTMENT,
      data: this.mergeLecturers(data),
      summary,
    };
  }

  /**
   * Thống kê theo khoa/phòng ban - sử dụng builder để lấy danh sách giảng viên theo khoa cho projects
   */
  private async getStatisticsByFacultyDepartmentProjects(filters: QueryFilters & { withContractNumber?: boolean }) {
    // Lấy danh sách giảng viên với thông tin khoa
    const service = new VisitingLecturerQueryService(this.dataSource);
    const { data: lecturers } = await service.queryWithProjects(filters, {
      groupBy: 'educationalSystem',
      includeContractNumbers: filters.withContractNumber,
    });

    // Nhóm theo khoa
    const facultyMap = new Map<
      string,
      {
        facultyDepartmentId: string;
        facultyDepartmentName: string;
        facultyDepartmentCode: string;
        totalLecturers: number;
        totalProjectHours: number;
        totalGross: number;
        totalTax: number;
        totalNet: number;
        lecturers: LecturerProjectsResult[];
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
          totalGross: 0,
          totalTax: 0,
          totalNet: 0,
          lecturers: [],
        });
      }

      const faculty = facultyMap.get(facultyId)!;
      faculty.totalLecturers++;
      faculty.totalProjectHours += lecturer.totalProjectHours || 0;
      faculty.lecturers.push(lecturer);

      faculty.totalGross += lecturer.educationalSystem?.gross || 0;
      faculty.totalTax += lecturer.educationalSystem?.tax || 0;
      faculty.totalNet += lecturer.educationalSystem?.net || 0;
    }

    const data = Array.from(facultyMap.values()).sort((a, b) =>
      a.facultyDepartmentName.localeCompare(b.facultyDepartmentName),
    );

    // Tính tổng
    const summary = {
      totalFacultyDepartments: data.length,
      totalLecturers: data.reduce((acc, item) => acc + item.totalLecturers, 0),
      totalProjectHours: data.reduce((acc, item) => acc + item.totalProjectHours, 0),
      totalGross: data.reduce((acc, item) => acc + item.totalGross, 0),
      totalTax: data.reduce((acc, item) => acc + item.totalTax, 0),
      totalNet: data.reduce((acc, item) => acc + item.totalNet, 0),
    };

    return {
      type: VisitingLecturerStatisticsType.BY_FACULTY_DEPARTMENT_PROJECTS,
      data: this.mergeLecturers(data),
      summary,
    };
  }

  private mergeLecturers(data: any[]) {
    return data.map((faculty) => {
      const lecturerMap = new Map();

      faculty.lecturers.forEach((lecturer: any) => {
        const id = lecturer.id;

        if (!lecturerMap.has(id)) {
          lecturerMap.set(id, {
            ...lecturer,
            educationalSystems: [lecturer.educationalSystem],
          });
        } else {
          lecturerMap.get(id).educationalSystems.push(lecturer.educationalSystem);
        }
      });

      return {
        ...faculty,
        lecturers: Array.from(lecturerMap.values()),
      };
    });
  }

  /**
   * Thống kê theo hệ đào tạo - sử dụng builder với groupByEducationalSystem
   */
  private async getStatisticsByEducationalSystem(filters: QueryFilters & { withContractNumber?: boolean }) {
    const service = new VisitingLecturerQueryService(this.dataSource);
    const { data: lecturers } = await service.queryWithStandards(filters, {
      groupBy: 'educationalSystem',
      includeContractNumbers: filters.withContractNumber,
    });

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
        totalGross: number;
        totalTax: number;
        totalNet: number;
        lecturers: LecturerStandardsResult[];
      }
    >();

    for (const lecturer of lecturers) {
      const es = lecturer.educationalSystem;
      if (!es) continue;
      const educationalSystemId = es.educationalSystemId;
      if (!educationalSystemId) continue;

      if (!educationalSystemMap.has(educationalSystemId)) {
        educationalSystemMap.set(educationalSystemId, {
          educationalSystemId: educationalSystemId,
          educationLevels: es.educationLevels || '',
          studentCategory: es.studentCategory || '',
          tuitions: es.tuitions || '',
          totalLecturers: 0,
          totalStandardHours: 0,
          totalGross: 0,
          totalTax: 0,
          totalNet: 0,
          lecturers: [],
        });
      }

      const educationalSystem = educationalSystemMap.get(educationalSystemId)!;
      educationalSystem.totalLecturers++;
      educationalSystem.totalStandardHours = round2(
        educationalSystem.totalStandardHours + (es.totalStandardHours || 0),
      );
      educationalSystem.totalGross = round2(educationalSystem.totalGross + (es.gross || 0));
      educationalSystem.totalTax = round2(educationalSystem.totalTax + (es.tax || 0));
      educationalSystem.totalNet = round2(educationalSystem.totalNet + (es.net || 0));
      educationalSystem.lecturers.push(lecturer);
    }

    const data = Array.from(educationalSystemMap.values()).sort((a, b) => a.totalNet - b.totalNet);

    // Tính tổng
    const summary = {
      totalEducationalSystems: educationalSystemMap.size,
      totalLecturers: lecturers.length,
      totalStandardHours: round2(lecturers.reduce((acc, item) => acc + (item.totalStandardHours || 0), 0)),
      totalGross: round2(lecturers.reduce((acc, item) => acc + (item.educationalSystem?.gross || 0), 0)),
      totalTax: round2(lecturers.reduce((acc, item) => acc + (item.educationalSystem?.tax || 0), 0)),
      totalNet: round2(lecturers.reduce((acc, item) => acc + (item.educationalSystem?.net || 0), 0)),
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
  private async getStatisticsByEducationalSystemProjects(filters: QueryFilters & { withContractNumber?: boolean }) {
    const service = new VisitingLecturerQueryService(this.dataSource);
    const { data: lecturers } = await service.queryWithProjects(filters, {
      groupBy: 'educationalSystem',
      includeContractNumbers: filters.withContractNumber,
    });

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
        totalGross: number;
        totalTax: number;
        totalNet: number;
        lecturers: LecturerProjectsResult[];
      }
    >();

    for (const lecturer of lecturers) {
      const es = lecturer.educationalSystem;
      if (!es) continue;
      const educationalSystemId = es.educationalSystemId;
      if (!educationalSystemId) continue;

      if (!educationalSystemMap.has(educationalSystemId)) {
        educationalSystemMap.set(educationalSystemId, {
          educationalSystemId: educationalSystemId,
          educationLevels: es.educationLevels || '',
          studentCategory: es.studentCategory || '',
          tuitions: es.tuitions || '',
          totalLecturers: 0,
          totalProjectHours: 0,
          totalGross: 0,
          totalTax: 0,
          totalNet: 0,
          lecturers: [],
        });
      }

      const educationalSystem = educationalSystemMap.get(educationalSystemId)!;
      educationalSystem.totalLecturers++;
      educationalSystem.totalProjectHours = round2(educationalSystem.totalProjectHours + (es.totalStandardHours || 0));
      educationalSystem.totalGross = round2(educationalSystem.totalGross + (es.gross || 0));
      educationalSystem.totalTax = round2(educationalSystem.totalTax + (es.tax || 0));
      educationalSystem.totalNet = round2(educationalSystem.totalNet + (es.net || 0));
      educationalSystem.lecturers.push(lecturer);
    }

    const data = Array.from(educationalSystemMap.values()).sort((a, b) => a.totalNet - b.totalNet);

    // Tính tổng
    const summary = {
      totalEducationalSystems: educationalSystemMap.size,
      totalLecturers: lecturers.length,
      totalProjectHours: round2(lecturers.reduce((acc, item) => acc + (item.totalProjectHours || 0), 0)),
      totalGross: round2(lecturers.reduce((acc, item) => acc + (item.educationalSystem?.gross || 0), 0)),
      totalTax: round2(lecturers.reduce((acc, item) => acc + (item.educationalSystem?.tax || 0), 0)),
      totalNet: round2(lecturers.reduce((acc, item) => acc + (item.educationalSystem?.net || 0), 0)),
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
  private async getStatisticsByVisitingLecturer(filters: QueryFilters & { withContractNumber?: boolean }) {
    const service = new VisitingLecturerQueryService(this.dataSource);
    const { data } = await service.queryWithStandards(filters, {
      groupBy: 'educationalSystem',
      includeContractNumbers: filters.withContractNumber,
    });

    // Tính tổng
    const summary = {
      totalLecturers: data.length,
      totalStandardHours: round2(data.reduce((acc, item) => acc + (item.totalStandardHours || 0), 0)),
      totalGross: round2(data.reduce((acc, item) => acc + (item.educationalSystem?.gross || 0), 0)),
      totalTax: round2(data.reduce((acc, item) => acc + (item.educationalSystem?.tax || 0), 0)),
      totalNet: round2(data.reduce((acc, item) => acc + (item.educationalSystem?.net || 0), 0)),
    };

    const map = new Map();

    for (const item of data) {
      const { educationalSystem, ...lecturer } = item;

      if (!map.has(item.id)) {
        map.set(item.id, { ...lecturer, educationalSystems: [] });
      }

      map.get(item.id).educationalSystems.push(educationalSystem);
    }

    const results = Array.from(map.values());

    return {
      type: VisitingLecturerStatisticsType.BY_VISITING_LECTURER,
      data: results
        .map((item) => ({
          ...item,
          totalGross: round2(item.educationalSystems.reduce((acc, es) => acc + (es.gross || 0), 0)),
          totalTax: round2(item.educationalSystems.reduce((acc, es) => acc + (es.tax || 0), 0)),
          totalNet: round2(item.educationalSystems.reduce((acc, es) => acc + (es.net || 0), 0)),
        }))
        .sort((a, b) => b.totalNet - a.totalNet),
      summary,
    };
  }

  /**
   * Thống kê chi tiết theo từng giảng viên mời - sử dụng builder cho projects
   */
  private async getStatisticsByVisitingLecturerProjects(filters: QueryFilters & { withContractNumber?: boolean }) {
    const service = new VisitingLecturerQueryService(this.dataSource);
    const { data } = await service.queryWithProjects(filters, {
      groupBy: 'educationalSystem',
      includeContractNumbers: filters.withContractNumber,
    });

    // Tính tổng
    const summary = {
      totalLecturers: data.length,
      totalProjectHours: round2(data.reduce((acc, item) => acc + (item.totalProjectHours || 0), 0)),
      totalGross: round2(data.reduce((acc, item) => acc + (item.educationalSystem?.gross || 0), 0)),
      totalTax: round2(data.reduce((acc, item) => acc + (item.educationalSystem?.tax || 0), 0)),
      totalNet: round2(data.reduce((acc, item) => acc + (item.educationalSystem?.net || 0), 0)),
    };

    const map = new Map();

    for (const item of data) {
      const { educationalSystem, ...lecturer } = item;

      if (!map.has(item.id)) {
        map.set(item.id, { ...lecturer, educationalSystems: [] });
      }

      map.get(item.id).educationalSystems.push(educationalSystem);
    }

    const results = Array.from(map.values());

    return {
      type: VisitingLecturerStatisticsType.BY_VISITING_LECTURER_PROJECTS,
      data: results
        .map((item) => ({
          ...item,
          totalGross: round2(item.educationalSystems.reduce((acc, es) => acc + (es.gross || 0), 0)),
          totalTax: round2(item.educationalSystems.reduce((acc, es) => acc + (es.tax || 0), 0)),
          totalNet: round2(item.educationalSystems.reduce((acc, es) => acc + (es.net || 0), 0)),
        }))
        .sort((a, b) => b.totalNet - a.totalNet),
      summary,
    };
  }

  /**
   * Thống kê theo kỳ học - sử dụng builder với các kỳ khác nhau
   */
  private async getStatisticsBySemester(filters: QueryFilters & { withContractNumber?: boolean }) {
    const service = new VisitingLecturerQueryService(this.dataSource);
    const { data: lecturers } = await service.queryWithStandards(filters, {
      groupBy: 'semester',
      includeContractNumbers: filters.withContractNumber,
    });

    const semesterMap = new Map<
      string,
      {
        semesterId: string;
        semesterName: string;
        totalLecturers: number;
        totalStandardHours: number;
        totalGross: number;
        totalTax: number;
        totalNet: number;
        lecturers: LecturerStandardsResult[];
      }
    >();

    for (const lecturer of lecturers) {
      const s = lecturer.standardsBySemester;
      if (!s) continue;
      const semesterId = s.semesterId;
      const semesterName = s.semesterName;
      if (!semesterName) continue;

      if (!semesterMap.has(semesterName)) {
        semesterMap.set(semesterName, {
          semesterId: semesterId,
          semesterName: semesterName,
          totalLecturers: 0,
          totalStandardHours: 0,
          totalGross: 0,
          totalTax: 0,
          totalNet: 0,
          lecturers: [],
        });
      }

      const semester = semesterMap.get(semesterName)!;
      semester.totalLecturers++;
      semester.totalStandardHours = round2(semester.totalStandardHours + (s.totalStandardHours || 0));
      semester.totalGross = round2(semester.totalGross + (s.totalGross || 0));
      semester.totalTax = round2(semester.totalTax + (s.totalTax || 0));
      semester.totalNet = round2(semester.totalNet + (s.totalNet || 0));
      semester.lecturers.push(lecturer);
    }

    // Tính tổng
    const summary = {
      totalSemesters: semesterMap.size,
      totalLecturers: lecturers.length,
      totalStandardHours: round2(lecturers.reduce((acc, item) => acc + (item.totalStandardHours || 0), 0)),
      totalGross: round2(lecturers.reduce((acc, item) => acc + (item.standardsBySemester?.totalGross || 0), 0)),
      totalTax: round2(lecturers.reduce((acc, item) => acc + (item.standardsBySemester?.totalTax || 0), 0)),
      totalNet: round2(lecturers.reduce((acc, item) => acc + (item.standardsBySemester?.totalNet || 0), 0)),
    };

    return {
      type: VisitingLecturerStatisticsType.BY_SEMESTER,
      data: Array.from(semesterMap.values()).sort((a, b) => a.semesterName.localeCompare(b.semesterName)),
      summary,
    };
  }

  /**
   * Thống kê theo đợt đồ án - sử dụng builder với các đợt đồ án khác nhau cho projects
   */
  private async getStatisticsByProjectBatch(filters: QueryFilters & { withContractNumber?: boolean }) {
    const service = new VisitingLecturerQueryService(this.dataSource);
    const { data: lecturers } = await service.queryWithProjects(filters, {
      groupBy: 'projectBatch',
      includeContractNumbers: filters.withContractNumber,
    });

    const projectBatchMap = new Map<
      string,
      {
        projectBatch: string;
        totalLecturers: number;
        totalProjectHours: number;
        totalGross: number;
        totalTax: number;
        totalNet: number;
        lecturers: any[];
      }
    >();

    for (const lecturer of lecturers) {
      const s = lecturer.projectsByBatch;
      if (!s) continue;
      const projectBatchName = String(s.projectBatch);
      if (!projectBatchName) continue;

      if (!projectBatchMap.has(projectBatchName)) {
        projectBatchMap.set(projectBatchName, {
          projectBatch: projectBatchName,
          totalLecturers: 0,
          totalProjectHours: 0,
          totalGross: 0,
          totalTax: 0,
          totalNet: 0,
          lecturers: [],
        });
      }

      const projectBatch = projectBatchMap.get(projectBatchName)!;
      projectBatch.totalLecturers++;
      projectBatch.totalProjectHours = round2(projectBatch.totalProjectHours + (s.totalProjectHours || 0));
      projectBatch.totalGross = round2(projectBatch.totalGross + (s.totalGross || 0));
      projectBatch.totalTax = round2(projectBatch.totalTax + (s.totalTax || 0));
      projectBatch.totalNet = round2(projectBatch.totalNet + (s.totalNet || 0));
      projectBatch.lecturers.push(lecturer);
    }

    // Tính tổng
    const summary = {
      totalProjectBatches: projectBatchMap.size,
      totalLecturers: lecturers.length,
      totalProjectHours: round2(lecturers.reduce((acc, item) => acc + (item.totalProjectHours || 0), 0)),
      totalGross: round2(lecturers.reduce((acc, item) => acc + (item.projectsByBatch?.totalGross || 0), 0)),
      totalTax: round2(lecturers.reduce((acc, item) => acc + (item.projectsByBatch?.totalTax || 0), 0)),
      totalNet: round2(lecturers.reduce((acc, item) => acc + (item.projectsByBatch?.totalNet || 0), 0)),
    };

    return {
      type: VisitingLecturerStatisticsType.BY_PROJECT_BATCH,
      data: Array.from(projectBatchMap.values()).sort((a, b) => a.projectBatch.localeCompare(b.projectBatch)),
      summary,
    };
  }
}
