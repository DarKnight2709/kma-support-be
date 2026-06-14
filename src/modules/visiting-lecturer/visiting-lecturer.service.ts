import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes } from 'crypto';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { SubjectEntity } from 'src/database/entities/subject.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { ApprovalResourceType, ApprovalStepCode } from 'src/shared/approval/approval-workflow.types';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { BatchApprovalTransitionDto } from 'src/shared/dto/approval-workflow-transition.dto';
import { BatchUpdateNotesDto } from 'src/shared/dto/batch-update-notes.dto';
import { VisitingLecturerQueryService } from 'src/shared/queries/visiting-lecturer-query';
import { ApprovalWorkflowService } from 'src/shared/services/approval-workflow.service';
import { extractSemesterIds } from 'src/shared/utils/extractSemesterIds';
import { isNameMatch, normalizeLecturerName, parseLecturerNames } from 'src/shared/utils/utils';
import { DataSource, In, Repository } from 'typeorm';
import {
  CreateVisitingLecturerSupplementLinkDto,
  CreateVisitingLecturerDto,
  QueryVisitingLecturerDto,
  QueryVisitingLecturerStatsWithPaginationDto,
  SubmitVisitingLecturerSupplementDto,
  UpdateVisitingLecturerDto,
  VerifyVisitingLecturerSupplementLinkDto,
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
    private readonly dataSource: DataSource,
    private readonly approvalWorkflowService: ApprovalWorkflowService,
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
    const { facultyDepartmentId, subjectId } = createVisitingLecturerDto;

    if (!isAdmin && !permission.scope.includes(facultyDepartmentId)) {
      throw new ForbiddenException('Bạn không có quyền thêm giảng viên mời ở khoa/phòng ban này');
    }

    const subject = await this.subjectRepository.findOne({
      where: { id: subjectId, facultyDepartmentId },
      select: { id: true },
    });

    if (!subject) throw new BadRequestException('Bộ môn không tồn tại hoặc không thuộc khoa được chọn');

    const generatedCode = await this.generateVisitingLecturerCode(facultyDepartmentId);

    const visitingLecturer = this.visitingLecturerRepository.create({
      ...createVisitingLecturerDto,
      code: generatedCode,
    });

    return await this.visitingLecturerRepository.save(visitingLecturer);
  }

  async createSupplementLink(
    id: string,
    dto: CreateVisitingLecturerSupplementLinkDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    const visitingLecturer = await this.visitingLecturerRepository.findOne({
      where: { id },
      select: {
        id: true,
        code: true,
        fullName: true,
        facultyDepartmentId: true,
      },
    });

    if (!visitingLecturer) {
      throw new NotFoundException('Không tìm thấy giảng viên mời');
    }

    if (!isAdmin && !permission.scope.includes(visitingLecturer.facultyDepartmentId)) {
      throw new ForbiddenException('Không có quyền tạo link bổ sung cho giảng viên mời này');
    }

    const expiresAt = new Date(dto.expiresAt);
    if (Number.isNaN(expiresAt.getTime()) || expiresAt <= new Date()) {
      throw new BadRequestException('Thời gian sống của link phải lớn hơn thời điểm hiện tại');
    }

    const token = randomBytes(32).toString('base64url');
    visitingLecturer.supplementTokenHash = this.hashSupplementToken(token);
    visitingLecturer.supplementExpiresAt = expiresAt;
    visitingLecturer.supplementSubmittedAt = null;

    await this.visitingLecturerRepository.save(visitingLecturer);

    return {
      token,
      expiresAt,
      lecturer: {
        id: visitingLecturer.id,
        code: visitingLecturer.code,
        fullName: visitingLecturer.fullName,
      },
    };
  }

  async verifySupplementLink(token: string, dto: VerifyVisitingLecturerSupplementLinkDto) {
    const visitingLecturer = await this.findValidSupplementLecturer(token);
    this.assertSupplementCode(visitingLecturer, dto.code);

    return {
      id: visitingLecturer.id,
      code: visitingLecturer.code,
      fullName: visitingLecturer.fullName,
      phone: visitingLecturer.phone,
      email: visitingLecturer.email,
      dateOfBirth: visitingLecturer.dateOfBirth,
      workPlace: visitingLecturer.workPlace,
      citizenId: visitingLecturer.citizenId,
      citizenIdIssueDate: visitingLecturer.citizenIdIssueDate,
      citizenIdIssuePlace: visitingLecturer.citizenIdIssuePlace,
      citizenIdFront: visitingLecturer.citizenIdFront,
      citizenIdBack: visitingLecturer.citizenIdBack,
      citizenIdAddress: visitingLecturer.citizenIdAddress,
      currentAddress: visitingLecturer.currentAddress,
      bankAccount: visitingLecturer.bankAccount,
      bankName: visitingLecturer.bankName,
      bankBranch: visitingLecturer.bankBranch,
      taxCode: visitingLecturer.taxCode,
      profileFile: visitingLecturer.profileFile,
      highestDegree: visitingLecturer.highestDegree,
      qrCode: visitingLecturer.qrCode,
      supplementExpiresAt: visitingLecturer.supplementExpiresAt,
    };
  }

  async submitSupplement(token: string, dto: SubmitVisitingLecturerSupplementDto) {
    const visitingLecturer = await this.findValidSupplementLecturer(token);
    this.assertSupplementCode(visitingLecturer, dto.code);

    const { code, ...supplementData } = dto;
    Object.entries(supplementData).forEach(([key, value]) => {
      if (value !== undefined) {
        Object.assign(visitingLecturer, { [key]: value });
      }
    });

    visitingLecturer.supplementSubmittedAt = new Date();

    await this.visitingLecturerRepository.save(visitingLecturer);

    return {
      id: visitingLecturer.id,
      submittedAt: visitingLecturer.supplementSubmittedAt,
    };
  }

  private hashSupplementToken(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }

  private async findValidSupplementLecturer(token: string) {
    const tokenHash = this.hashSupplementToken(token);
    const visitingLecturer = await this.visitingLecturerRepository.findOne({
      where: { supplementTokenHash: tokenHash },
    });

    if (!visitingLecturer) {
      throw new NotFoundException('Link bổ sung thông tin không tồn tại');
    }

    if (visitingLecturer.supplementSubmittedAt) {
      throw new BadRequestException('Link bổ sung thông tin đã được sử dụng');
    }

    if (!visitingLecturer.supplementExpiresAt || visitingLecturer.supplementExpiresAt <= new Date()) {
      throw new BadRequestException('Link bổ sung thông tin đã hết hạn');
    }

    return visitingLecturer;
  }

  private assertSupplementCode(visitingLecturer: VisitingLecturerEntity, code: string) {
    if (visitingLecturer.code.trim().toLowerCase() !== code.trim().toLowerCase()) {
      throw new BadRequestException('Mã giảng viên không đúng với link bổ sung thông tin');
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
      fullyApproved,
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
        .leftJoinAndSelect('visitingLecturer.approvalWorkflowInstance', 'approvalWorkflowInstance')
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
          'visitingLecturer.notes',
          'approvalWorkflowInstance.id',
          'approvalWorkflowInstance.resourceType',
          'approvalWorkflowInstance.currentLevel',
          'approvalWorkflowInstance.approvalStatus',
          'approvalWorkflowInstance.status',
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

      if (fullyApproved !== undefined) {
        queryBuilder.andWhere(
          fullyApproved
            ? 'approvalWorkflowInstance.currentLevel >= :visitingLecturerApprovalMaxLevel'
            : '(approvalWorkflowInstance.id IS NULL OR approvalWorkflowInstance.currentLevel < :visitingLecturerApprovalMaxLevel)',
          { visitingLecturerApprovalMaxLevel: 3 },
        );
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
      const data = (await queryBuilder.getMany()).map((visitingLecturer) => ({
        ...visitingLecturer,
        approvalWorkflowInstance: visitingLecturer.approvalWorkflowInstance
          ? {
              ...visitingLecturer.approvalWorkflowInstance,
              fullyApproved: (visitingLecturer.approvalWorkflowInstance.currentLevel ?? 0) >= 3,
            }
          : null,
      }));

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

    if (!isAdmin && !permission.scope.includes(visitingLecturer.facultyDepartmentId)) {
      throw new ForbiddenException('Không có quyền truy cập giảng viên mời này');
    }

    return visitingLecturer;
  }

  async update(
    id: string,
    updateVisitingLecturerDto: UpdateVisitingLecturerDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    const visitingLecturer = await this.visitingLecturerRepository.findOne({
      where: { id },
      relations: { approvalWorkflowInstance: true },
    });

    if (!visitingLecturer) {
      throw new NotFoundException('Không tìm thấy giảng viên mời');
    }
    if ((visitingLecturer.approvalWorkflowInstance?.currentLevel ?? 0) >= 3) {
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
    const [facultyDepartment, subject] = await Promise.all([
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
    ]);

    if (isChangingDepartment) {
      if (!facultyDepartment) throw new NotFoundException('Không tìm thấy phòng ban/khoa');
      if (!subject) throw new BadRequestException('Bộ môn không tồn tại hoặc không thuộc khoa được chọn');
      visitingLecturer.facultyDepartmentId = facultyDepartment.id;
      visitingLecturer.subjectId = subject.id;
    }

    Object.assign(visitingLecturer, rest);

    return await this.visitingLecturerRepository.save(visitingLecturer);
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

  async batchFacultyApprove(
    dto: BatchApprovalTransitionDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ): Promise<void> {
    await this.transitionApproval(ApprovalStepCode.Faculty, dto, permission, isAdmin);
  }

  async batchUpdateNotes(dto: BatchUpdateNotesDto, permission: CurrentPermissionType, isAdmin: boolean) {
    const ids = dto.data.map((item) => item.id);
    const visitingLecturers = await this.visitingLecturerRepository.find({
      where: { id: In(ids) },
      select: {
        id: true,
        facultyDepartmentId: true,
        notes: true,
      },
    });

    if (visitingLecturers.length !== ids.length) {
      throw new BadRequestException('Danh sách ID giảng viên mời không hợp lệ');
    }

    const notesById = new Map(dto.data.map((item) => [item.id, item.notes ?? '']));
    for (const visitingLecturer of visitingLecturers) {
      if (!isAdmin && !permission.scope.includes(visitingLecturer.facultyDepartmentId)) {
        throw new ForbiddenException(`Không có quyền truy cập giảng viên mời: ${visitingLecturer.id}`);
      }
      visitingLecturer.notes = notesById.get(visitingLecturer.id) ?? '';
    }

    await this.visitingLecturerRepository.save(visitingLecturers);

    return;
  }

  async batchTrainingApprove(
    dto: BatchApprovalTransitionDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ): Promise<void> {
    await this.transitionApproval(ApprovalStepCode.Training, dto, permission, isAdmin);
  }

  async batchAcademyApprove(dto: BatchApprovalTransitionDto, permission: CurrentPermissionType, isAdmin: boolean) {
    await this.transitionApproval(ApprovalStepCode.Academy, dto, permission, isAdmin);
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

  private async transitionApproval(
    stepCode: ApprovalStepCode,
    dto: BatchApprovalTransitionDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      await this.approvalWorkflowService.batchTransition(manager, {
        resourceType: ApprovalResourceType.VisitingLecturer,
        stepCode,
        items: dto.items,
        entityTarget: VisitingLecturerEntity,
        where: {},
        select: {
          id: true,
          facultyDepartmentId: true,
          notes: true,
        },
        emptyMessage: 'Không tìm thấy giảng viên mời nào',
        invalidMessage: 'Danh sách ID giảng viên mời không hợp lệ',
        validateEntities: (visitingLecturers) => {
          for (const visitingLecturer of visitingLecturers) {
            if (!isAdmin && !permission.scope.includes(visitingLecturer.facultyDepartmentId)) {
              throw new ForbiddenException(`Không có quyền truy cập giảng viên mời: ${visitingLecturer.id}`);
            }
          }
        },
        beforeSave: (visitingLecturer, item, isApprove) => {
          visitingLecturer.notes = isApprove ? '' : item.notes || visitingLecturer.notes;
        },
      });
    });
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
}
