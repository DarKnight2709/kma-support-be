import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { ScientificResearchTypesEntity } from 'src/database/entities/scientific-research-types.entity';
import { ScientificResearchEntity } from 'src/database/entities/scientific-research.entity';
import { UserEntity } from 'src/database/entities/user.entity';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { BatchApprovalActionDto } from 'src/shared/dto/ApprovalActionDto.dto';
import { ApprovalStatus } from 'src/shared/enums/approval-status';
import { Brackets, DataSource, Equal, In, LessThanOrEqual, MoreThanOrEqual, Repository, TreeRepository } from 'typeorm';
import {
  CreateScientificResearchDto,
  QueryScientificResearchDto,
  UpdateScientificResearchDto,
} from '../dto/scientific-research.dto';
import { DynamicFieldValidatorService } from './dynamic-field-validator.service';

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

@Injectable()
export class ScientificResearchService {
  private readonly typeRepo: TreeRepository<ScientificResearchTypesEntity>;
  constructor(
    @InjectRepository(ScientificResearchEntity)
    private readonly researchRepo: Repository<ScientificResearchEntity>,
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
    @InjectRepository(AcademicYearEntity)
    private readonly academicYearRepo: Repository<AcademicYearEntity>,
    @InjectRepository(FacultyDepartmentEntity)
    private readonly facultyDepartmentRepo: Repository<FacultyDepartmentEntity>,
    private readonly fieldValidator: DynamicFieldValidatorService,
    private readonly dataSource: DataSource,
  ) {
    this.typeRepo = this.dataSource.getTreeRepository(ScientificResearchTypesEntity);
  }

  async create(dto: CreateScientificResearchDto): Promise<ScientificResearchEntity> {
    // Validate type exists and level > 0
    const type = await this.typeRepo.findOne({
      where: { id: dto.typeId },
      relations: { parent: true },
    });
    if (!type) {
      throw new NotFoundException('Loại nghiên cứu khoa học không tồn tại');
    }
    if (type.level === 0) {
      throw new BadRequestException('Loại nghiên cứu khoa học không hợp lệ. Vui lòng chọn loại con cụ thể');
    }

    // Validate mainAuthorIds required
    if (!dto.mainAuthorIds || dto.mainAuthorIds.length === 0) {
      throw new BadRequestException(
        'Danh sách tác giả chính, chủ biên không được để trống, phải có ít nhất 1 người thuộc học viện',
      );
    }

    // Validate no duplicate between mainAuthorIds and memberIds
    const allInternalIds = [...(dto.mainAuthorIds ?? []), ...(dto.memberIds ?? [])];
    const uniqueInternalIds = new Set(allInternalIds);
    if (uniqueInternalIds.size !== allInternalIds.length) {
      throw new BadRequestException('Danh sách thành viên không hợp lệ. Một thành viên không được xuất hiện nhiều lần');
    }

    // Validate external members uniqueness (fullName + workUnit)
    const externalMainAuthors = dto.externalMainAuthors ?? [];
    const externalMembers = dto.externalMembers ?? [];
    const allExternals = [...externalMainAuthors, ...externalMembers];
    const externalSet = new Set(allExternals.map((e) => `${e.fullName}-${e.workUnit}`));
    if (externalSet.size !== allExternals.length) {
      throw new BadRequestException('Các thành viên ngoài học viện không được trùng nhau (cùng tên và đơn vị)');
    }

    // Load related entities
    const [mainAuthors, members, academicYears, facultyDepartment] = await Promise.all([
      dto.mainAuthorIds?.length ? this.userRepo.find({ where: { id: In(dto.mainAuthorIds) } }) : Promise.resolve([]),
      dto.memberIds?.length ? this.userRepo.find({ where: { id: In(dto.memberIds) } }) : Promise.resolve([]),
      dto.academicYearIds?.length
        ? this.academicYearRepo.find({ where: { id: In(dto.academicYearIds) } })
        : Promise.resolve([]),
      dto.facultyDepartmentId
        ? this.facultyDepartmentRepo.findOne({ where: { id: dto.facultyDepartmentId } })
        : Promise.resolve(null),
    ]);

    // Validate all IDs exist
    this.validateEntityIds(mainAuthors, dto.mainAuthorIds, 'Một hoặc nhiều tác giả chính không tồn tại');
    this.validateEntityIds(members, dto.memberIds, 'Một hoặc nhiều thành viên không tồn tại');
    this.validateEntityIds(academicYears, dto.academicYearIds, 'Một hoặc nhiều năm học không tồn tại');

    // Validate academic years not empty
    if (academicYears.length === 0) {
      throw new BadRequestException('Danh sách năm học không được để trống');
    }

    // Validate at least one internal member
    if (mainAuthors.length === 0 && members.length === 0) {
      throw new BadRequestException('Phải có ít nhất 1 thành viên thuộc học viện');
    }

    // Validate faculty department based on type settings
    const parentType = type.parent ?? type;
    if (parentType.withFacultyDepartment) {
      if (!dto.facultyDepartmentId || !facultyDepartment) {
        throw new BadRequestException('Khoa/phòng ban không được để trống');
      }
    }
    if (dto.facultyDepartmentId && !facultyDepartment) {
      throw new BadRequestException('Khoa/phòng ban không tồn tại');
    }

    // Get field definitions from parent or type itself
    const fieldDefinitions = parentType.fieldDefinitions ?? [];
    const fieldValues = this.fieldValidator.validateAndSanitize(dto.fieldValues ?? {}, fieldDefinitions);

    const research = this.researchRepo.create({
      name: dto.name,
      typeId: dto.typeId,
      mainAuthors,
      externalMainAuthors: dto.externalMainAuthors ?? [],
      members,
      externalMembers: dto.externalMembers ?? [],
      academicYears,
      facultyDepartment: parentType.withFacultyDepartment ? (facultyDepartment ?? undefined) : undefined,
      facultyDepartmentId: parentType.withFacultyDepartment ? dto.facultyDepartmentId : undefined,
      fieldValues,
      files: dto.files,
    });

    return await this.researchRepo.save(research);
  }

  async findAll(query: QueryScientificResearchDto) {
    const { page, limit, ...filters } = query;
    const skip = (page - 1) * limit;

    const qb = this.researchRepo
      .createQueryBuilder('research')
      .leftJoinAndSelect('research.type', 'type')
      .leftJoinAndSelect('type.parent', 'parent')
      .leftJoinAndSelect('research.mainAuthors', 'mainAuthors')
      .leftJoinAndSelect('research.members', 'members')
      .leftJoinAndSelect('research.academicYears', 'academicYears')
      .leftJoinAndSelect('research.facultyDepartment', 'facultyDepartment')
      .select([
        'research.id',
        'research.name',
        'research.typeId',
        'research.fieldValues',
        'research.files',
        'research.externalMainAuthors',
        'research.externalMembers',
        'research.approval',
        'research.approvalStatus',
        'research.notes',
        'research.createdAt',
        'research.updatedAt',
        'type.id',
        'type.parentId',
        'type.name',
        'type.standardHours',
        'parent.id',
        'parent.name',
        'parent.withFacultyDepartment',
        'parent.divideEqually',
        'parent.fieldDefinitions',
        'mainAuthors.id',
        'mainAuthors.fullName',
        'mainAuthors.code',
        'members.id',
        'members.fullName',
        'members.code',
        'academicYears.id',
        'academicYears.yearCode',
        'facultyDepartment.id',
        'facultyDepartment.name',
        'facultyDepartment.code',
      ]);

    if (filters.academicYearId) {
      qb.andWhere(
        `EXISTS (
                  SELECT 1 
                  FROM tbl_scientific_research_academic_years sray
                  WHERE sray.scientific_research_id = research.id
                  AND sray.academic_year_id = :academicYearId
                )`,
        { academicYearId: filters.academicYearId },
      );
    }

    if (filters.typeId) {
      qb.andWhere('type.parentId = :typeId', { typeId: filters.typeId });
    }

    if (filters.facultyDepartmentId) {
      qb.andWhere(
        new Brackets((qb2) => {
          // Luôn check theo facultyDepartmentId của research
          qb2.where('research.facultyDepartmentId = :fid', {
            fid: filters.facultyDepartmentId,
          });

          // Chỉ check members/mainAuthors khi parent.withFacultyDepartment = true
          // Dùng EXISTS subquery để tránh sai kết quả do LEFT JOIN
          qb2.orWhere(
            `(
            parent.withFacultyDepartment = false
            AND (
              EXISTS (
                SELECT 1 FROM tbl_scientific_research_members srm
                JOIN tbl_users u ON u.id = srm.user_id
                WHERE srm.scientific_research_id = research.id
                AND u.faculty_department_id = :fid
              )
              OR EXISTS (
                SELECT 1 FROM tbl_scientific_research_main_authors srma
                JOIN tbl_users u ON u.id = srma.user_id
                WHERE srma.scientific_research_id = research.id
                AND u.faculty_department_id = :fid
              )
            )
          )`,
            { fid: filters.facultyDepartmentId },
          );
        }),
      );
    }

    if (filters.search) {
      qb.andWhere(
        new Brackets((qb2) => {
          qb2
            .where('research.name ILIKE :search', { search: `%${filters.search}%` })
            .orWhere('members.fullName ILIKE :search', { search: `%${filters.search}%` })
            .orWhere(
              `EXISTS (
              SELECT 1 FROM jsonb_array_elements(research.externalMembers) AS em
              WHERE em->>'fullName' ILIKE :search
            )`,
              { search: `%${filters.search}%` },
            )
            .orWhere(
              `EXISTS (
              SELECT 1 FROM jsonb_array_elements(research.externalMembers) AS em
              WHERE em->>'workUnit' ILIKE :search
            )`,
              { search: `%${filters.search}%` },
            )
            .orWhere('mainAuthors.fullName ILIKE :search', { search: `%${filters.search}%` })
            .orWhere(
              `EXISTS (
                SELECT 1 FROM jsonb_array_elements(research.externalMainAuthors) AS em
                WHERE em->>'fullName' ILIKE :search
              )`,
              { search: `%${filters.search}%` },
            )
            .orWhere(
              `EXISTS (
                SELECT 1 FROM jsonb_array_elements(research.externalMainAuthors) AS em
                WHERE em->>'workUnit' ILIKE :search
              )`,
              { search: `%${filters.search}%` },
            );
        }),
      );
    }

    // Tách count query để tránh lỗi với pagination + leftJoin nhiều-nhiều
    const total = await qb.getCount();
    const data = await qb.skip(skip).take(limit).orderBy('research.createdAt', 'DESC').getMany();

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async update(id: string, dto: UpdateScientificResearchDto): Promise<ScientificResearchEntity> {
    const research = await this.researchRepo.findOne({
      where: { id },
      relations: {
        type: { parent: true },
        mainAuthors: true,
        members: true,
        academicYears: true,
        facultyDepartment: true,
      },
    });
    if (!research) {
      throw new NotFoundException('Nghiên cứu khoa học không tồn tại');
    }

    // Validate mainAuthorIds required
    if (!dto.mainAuthorIds || dto.mainAuthorIds.length === 0) {
      throw new BadRequestException(
        'Danh sách tác giả chính, chủ biên không được để trống, phải có ít nhất 1 người thuộc học viện',
      );
    }

    // Validate no duplicate between mainAuthorIds and memberIds
    const allInternalIds = [...(dto.mainAuthorIds ?? []), ...(dto.memberIds ?? [])];
    const uniqueInternalIds = new Set(allInternalIds);
    if (uniqueInternalIds.size !== allInternalIds.length) {
      throw new BadRequestException('Danh sách thành viên không hợp lệ. Một thành viên không được xuất hiện nhiều lần');
    }

    // Validate external members uniqueness
    const externalMainAuthors = dto.externalMainAuthors ?? [];
    const externalMembers = dto.externalMembers ?? [];
    const allExternals = [...externalMainAuthors, ...externalMembers];
    const externalSet = new Set(allExternals.map((e) => `${e.fullName}-${e.workUnit}`));
    if (externalSet.size !== allExternals.length) {
      throw new BadRequestException('Các thành viên ngoài học viện không được trùng nhau (cùng tên và đơn vị)');
    }

    // Handle type change
    let type = research.type;
    if (dto.typeId && dto.typeId !== research.typeId) {
      const newType = await this.typeRepo.findOne({
        where: { id: dto.typeId },
        relations: { parent: true },
      });
      if (!newType) {
        throw new NotFoundException('Loại nghiên cứu khoa học không tồn tại');
      }
      if (newType.level === 0) {
        throw new BadRequestException('Loại nghiên cứu khoa học không hợp lệ. Vui lòng chọn loại con cụ thể');
      }
      type = newType;
      research.typeId = dto.typeId;
    }

    // Load related entities
    const [mainAuthors, members, academicYears, facultyDepartment] = await Promise.all([
      dto.mainAuthorIds?.length ? this.userRepo.find({ where: { id: In(dto.mainAuthorIds) } }) : Promise.resolve([]),
      dto.memberIds?.length ? this.userRepo.find({ where: { id: In(dto.memberIds) } }) : Promise.resolve([]),
      dto.academicYearIds?.length
        ? this.academicYearRepo.find({ where: { id: In(dto.academicYearIds) } })
        : Promise.resolve([]),
      dto.facultyDepartmentId
        ? this.facultyDepartmentRepo.findOne({ where: { id: dto.facultyDepartmentId } })
        : Promise.resolve(null),
    ]);

    // Validate all IDs exist
    this.validateEntityIds(mainAuthors, dto.mainAuthorIds, 'Một hoặc nhiều tác giả chính không tồn tại');
    this.validateEntityIds(members, dto.memberIds, 'Một hoặc nhiều thành viên không tồn tại');
    this.validateEntityIds(academicYears, dto.academicYearIds, 'Một hoặc nhiều năm học không tồn tại');

    // Validate academic years not empty
    if (academicYears.length === 0) {
      throw new BadRequestException('Danh sách năm học không được để trống');
    }

    // Validate at least one internal member
    if (mainAuthors.length === 0 && members.length === 0) {
      throw new BadRequestException('Phải có ít nhất 1 thành viên thuộc học viện');
    }

    // Validate faculty department based on type settings
    const parentType = type.parent ?? type;
    if (parentType.withFacultyDepartment) {
      if (!dto.facultyDepartmentId || !facultyDepartment) {
        throw new BadRequestException('Khoa/phòng ban không được để trống');
      }
    }
    if (dto.facultyDepartmentId && !facultyDepartment) {
      throw new BadRequestException('Khoa/phòng ban không tồn tại');
    }

    // Get field definitions and validate/merge fieldValues
    const fieldDefinitions = parentType.fieldDefinitions ?? [];
    const fieldValues = this.fieldValidator.validateAndSanitize(dto.fieldValues ?? {}, fieldDefinitions);

    // Update entity
    research.name = dto.name;
    research.mainAuthors = mainAuthors;
    research.externalMainAuthors = dto.externalMainAuthors ?? [];
    research.members = members;
    research.externalMembers = dto.externalMembers ?? [];
    research.academicYears = academicYears;
    research.facultyDepartment = parentType.withFacultyDepartment ? facultyDepartment : null;
    research.facultyDepartmentId = parentType.withFacultyDepartment ? (dto.facultyDepartmentId ?? null) : null;
    research.fieldValues = fieldValues;
    research.files = dto.files;
    return await this.researchRepo.save(research);
  }

  async remove(id: string): Promise<void> {
    const research = await this.researchRepo.findOne({ where: { id } });
    if (!research) {
      throw new NotFoundException('Nghiên cứu khoa học không tồn tại');
    }
    await this.researchRepo.remove(research);
  }

  async batchFacultyApprove(
    dto: BatchApprovalActionDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const ids = dto.data.map((s) => s.id);

      const scientificResearches = await manager.find(ScientificResearchEntity, {
        where: {
          id: In(ids),
          approval: LessThanOrEqual(0),
        },
        relations: {
          type: {
            parent: true,
          },
          mainAuthors: true,
          members: true,
        },
        select: {
          id: true,
          approval: true,
          facultyDepartmentId: true,
          type: {
            id: true,
            parent: {
              id: true,
              withFacultyDepartment: true,
            },
          },
        },
      });

      if (scientificResearches.length === 0) {
        throw new NotFoundException('Không tìm thấy nghiên cứu khoa học nào');
      }

      if (scientificResearches.length !== new Set(ids).size) {
        throw new BadRequestException('Danh sách ID nghiên cứu khoa học không hợp lệ');
      }

      for (const scientificResearch of scientificResearches) {
        if (
          !isAdmin &&
          scientificResearch.type?.parent?.withFacultyDepartment &&
          !permission.scope.includes(scientificResearch?.facultyDepartmentId ?? '')
        ) {
          throw new ForbiddenException(`Không có quyền truy cập nghiên cứu khoa học`);
        } else if (!isAdmin && !scientificResearch.type?.parent?.withFacultyDepartment) {
          const facultyDepartmentIds = new Set([
            ...scientificResearch.mainAuthors.map((author) => author.facultyDepartmentId),
            ...scientificResearch.members.map((member) => member.facultyDepartmentId),
          ]);
          if (Array.from(facultyDepartmentIds).every((id) => !permission.scope.includes(id))) {
            throw new ForbiddenException(`Không có quyền truy cập nghiên cứu khoa học`);
          }
        }
      }

      await manager.update(
        ScientificResearchEntity,
        { id: In(ids) },
        { approval: 1, approvalStatus: ApprovalStatus.APPROVED, notes: '' },
      );
    });
  }

  // === APPROVAL WORKFLOW METHODS ===

  async batchTrainingApprove(
    dto: BatchApprovalActionDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const ids = dto.data.map((s) => s.id);

      const scientificResearches = await manager.find(ScientificResearchEntity, {
        where: {
          id: In(ids),
          approval: Equal(1),
        },
        relations: {
          type: {
            parent: true,
          },
          mainAuthors: true,
          members: true,
        },
        select: {
          id: true,
          approval: true,
          facultyDepartmentId: true,
          type: {
            id: true,
            parent: {
              id: true,
              withFacultyDepartment: true,
            },
          },
        },
      });

      if (scientificResearches.length === 0) {
        throw new NotFoundException('Không tìm thấy nghiên cứu khoa học nào');
      }

      if (scientificResearches.length !== new Set(ids).size) {
        throw new BadRequestException('Danh sách ID nghiên cứu khoa học không hợp lệ');
      }

      const dtoMap = new Map(dto.data.map((s) => [s.id, s]));

      for (const scientificResearch of scientificResearches) {
        if (
          !isAdmin &&
          scientificResearch.type?.parent?.withFacultyDepartment &&
          !permission.scope.includes(scientificResearch?.facultyDepartmentId ?? '')
        ) {
          throw new ForbiddenException(`Không có quyền truy cập nghiên cứu khoa học`);
        } else if (!isAdmin && !scientificResearch.type?.parent?.withFacultyDepartment) {
          const facultyDepartmentIds = new Set([
            ...scientificResearch.mainAuthors.map((author) => author.facultyDepartmentId),
            ...scientificResearch.members.map((member) => member.facultyDepartmentId),
          ]);
          if (Array.from(facultyDepartmentIds).every((id) => !permission.scope.includes(id))) {
            throw new ForbiddenException(`Không có quyền truy cập nghiên cứu khoa học`);
          }
        }
      }

      const scientificResearchesToUpdate: ScientificResearchEntity[] = [];

      for (const scientificResearch of scientificResearches) {
        const scientificResearchDto = dtoMap.get(scientificResearch.id)!;

        if (scientificResearchDto.isApprove === undefined) {
          throw new BadRequestException('Trạng thái duyệt không được để trống');
        }

        scientificResearch.approval = scientificResearchDto.isApprove ? 2 : 0;
        scientificResearch.approvalStatus = scientificResearchDto.isApprove
          ? ApprovalStatus.APPROVED
          : ApprovalStatus.REJECTED;
        scientificResearch.notes = scientificResearchDto.isApprove
          ? ''
          : scientificResearchDto.notes || scientificResearch.notes;

        scientificResearchesToUpdate.push(scientificResearch);
      }

      await manager.save(ScientificResearchEntity, scientificResearchesToUpdate);
    });
  }

  // Văn phòng có thể bỏ duyệt đào tạo khi đào tạo đã duyệt trước đó
  async batchAcademyApprove(dto: BatchApprovalActionDto, permission: CurrentPermissionType, isAdmin: boolean) {
    await this.dataSource.transaction(async (manager) => {
      const ids = dto.data.map((s) => s.id);

      const scientificResearches = await manager.find(ScientificResearchEntity, {
        where: {
          id: In(ids),
          approval: MoreThanOrEqual(2),
        },
        relations: {
          type: {
            parent: true,
          },
          mainAuthors: true,
          members: true,
        },
        select: {
          id: true,
          approval: true,
          facultyDepartmentId: true,
          type: {
            id: true,
            parent: {
              id: true,
              withFacultyDepartment: true,
            },
          },
        },
      });

      if (scientificResearches.length === 0) {
        throw new NotFoundException('Không tìm thấy nghiên cứu khoa học nào');
      }

      if (scientificResearches.length !== new Set(ids).size) {
        throw new BadRequestException('Danh sách ID nghiên cứu khoa học không hợp lệ');
      }

      const dtoMap = new Map(dto.data.map((s) => [s.id, s]));

      for (const scientificResearch of scientificResearches) {
        if (
          !isAdmin &&
          scientificResearch.type?.parent?.withFacultyDepartment &&
          !permission.scope.includes(scientificResearch?.facultyDepartmentId ?? '')
        ) {
          throw new ForbiddenException(`Không có quyền truy cập nghiên cứu khoa học`);
        } else if (!isAdmin && !scientificResearch.type?.parent?.withFacultyDepartment) {
          const facultyDepartmentIds = new Set([
            ...scientificResearch.mainAuthors.map((author) => author.facultyDepartmentId),
            ...scientificResearch.members.map((member) => member.facultyDepartmentId),
          ]);
          if (Array.from(facultyDepartmentIds).every((id) => !permission.scope.includes(id))) {
            throw new ForbiddenException(`Không có quyền truy cập nghiên cứu khoa học`);
          }
        }
      }

      const scientificResearchesToUpdate: ScientificResearchEntity[] = [];

      for (const scientificResearch of scientificResearches) {
        const scientificResearchDto = dtoMap.get(scientificResearch.id)!;

        if (scientificResearchDto.isApprove === undefined) {
          throw new BadRequestException('Trạng thái duyệt không được để trống');
        }

        scientificResearch.approval = scientificResearchDto.isApprove ? 3 : 1;
        scientificResearch.approvalStatus = scientificResearchDto.isApprove
          ? ApprovalStatus.APPROVED
          : ApprovalStatus.REJECTED;
        scientificResearch.notes = scientificResearchDto.isApprove
          ? ''
          : scientificResearchDto.notes || scientificResearch.notes;

        scientificResearchesToUpdate.push(scientificResearch);
      }

      await manager.save(ScientificResearchEntity, scientificResearchesToUpdate);
    });
  }

  private validateEntityIds<T extends { id: string }>(
    entities: T[],
    ids: string[] | undefined,
    errorMessage: string,
  ): void {
    if (ids?.length && entities.length !== ids.length) {
      throw new BadRequestException(errorMessage);
    }
  }
}
