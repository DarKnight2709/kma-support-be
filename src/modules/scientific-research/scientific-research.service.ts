import {
  BadRequestException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { ScientificResearchTypesEntity } from 'src/database/entities/scientific-research-types.entity';
import { ScientificResearchEntity } from 'src/database/entities/scientific-research.entity';
import { UserEntity } from 'src/database/entities/user.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { DynamicFieldsSchema } from 'src/database/interface/scientific-research-types.types';
import { ScientificResearchQueryBuilder } from 'src/shared/builder-pattern/ScientificResearchQueryBuilder';
import { validateAndProcessDynamicFields } from 'src/shared/utils/dynamic-fields.validator';
import { DataSource, FindOptionsWhere, ILike, In, Repository } from 'typeorm';
import {
  CreateScientificResearchDto,
  GetStatsScientificResearchDto,
  QueryScientificResearchDto,
  StatsScientificRearchType,
  UpdateScientificResearchDto,
} from './scientific-research.dto';

@Injectable()
export class ScientificResearchService {
  private readonly logger = new Logger(ScientificResearchService.name);

  constructor(
    @InjectRepository(ScientificResearchEntity)
    private readonly scientificResearchRepository: Repository<ScientificResearchEntity>,
    @InjectRepository(ScientificResearchTypesEntity)
    private readonly scientificResearchTypesRepository: Repository<ScientificResearchTypesEntity>,
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
    @InjectRepository(AcademicYearEntity)
    private readonly academicYearRepository: Repository<AcademicYearEntity>,
    @InjectRepository(FacultyDepartmentEntity)
    private readonly facultyDepartmentRepository: Repository<FacultyDepartmentEntity>,
    @InjectRepository(VisitingLecturerEntity)
    private readonly visitingLecturerRepository: Repository<VisitingLecturerEntity>,
    private readonly dataSource: DataSource,
  ) {}

  async create(createDto: CreateScientificResearchDto) {
    try {
      if (!createDto.mainAuthorIds || createDto.mainAuthorIds.length === 0) {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message:
            'Danh sách tác giả chính, chủ biên không được để trống, phải có ít nhất 1 người thuộc học viện',
        });
      }

      const memberIds = new Set([
        ...(createDto.memberIds ?? []),
        ...(createDto.externalMemberIds ?? []),
        ...(createDto.mainAuthorIds ?? []),
        ...(createDto.externalMainAuthorIds ?? []),
      ]);

      if (
        memberIds.size !==
        (createDto.memberIds?.length ?? 0) +
          (createDto.externalMemberIds?.length ?? 0) +
          (createDto.mainAuthorIds?.length ?? 0) +
          (createDto.externalMainAuthorIds?.length ?? 0)
      ) {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message:
            'Danh sách thành viên không hợp lệ. Một thành viên không được xuất hiện nhiều lần',
        });
      }

      // Validate type exists
      const type = await this.scientificResearchTypesRepository.findOne({
        where: { id: createDto.typeId },
        relations: {
          parent: true,
        },
      });

      if (!type) {
        throw new NotFoundException({
          statusCode: HttpStatus.NOT_FOUND,
          message: 'Loại nghiên cứu khoa học không tồn tại',
        });
      }

      if (type.level === 0) {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message: 'Loại nghiên cứu khoa học không hợp lệ',
        });
      }

      if (
        type.parent?.withFacultyDepartment === false &&
        createDto.facultyDepartmentId
      ) {
        createDto.facultyDepartmentId = undefined;
      }

      // Validate and process dynamic fields
      const processedDynamicFields = validateAndProcessDynamicFields(
        createDto.dynamicFields,
        type.parent?.dynamicFieldsSchema ?? null,
      );

      // Validate and load related entities
      const [
        mainAuthors,
        externalMainAuthors,
        members,
        externalMembers,
        academicYears,
        facultyDepartment,
      ] = await Promise.all([
        createDto.mainAuthorIds?.length
          ? this.userRepository.find({
              where: { id: In(createDto.mainAuthorIds) },
            })
          : Promise.resolve([]),
        createDto.externalMainAuthorIds?.length
          ? this.visitingLecturerRepository.find({
              where: { id: In(createDto.externalMainAuthorIds) },
            })
          : Promise.resolve([]),
        createDto.memberIds?.length
          ? this.userRepository.find({
              where: { id: In(createDto.memberIds) },
            })
          : Promise.resolve([]),
        createDto.externalMemberIds?.length
          ? this.visitingLecturerRepository.find({
              where: { id: In(createDto.externalMemberIds) },
            })
          : Promise.resolve([]),
        createDto.academicYearIds?.length
          ? this.academicYearRepository.find({
              where: { id: In(createDto.academicYearIds) },
            })
          : Promise.resolve([]),
        createDto.facultyDepartmentId
          ? this.facultyDepartmentRepository.findOne({
              where: { id: createDto.facultyDepartmentId },
            })
          : Promise.resolve(null),
      ]);

      // Validate all IDs exist
      this.validateEntityIds(
        mainAuthors,
        createDto.mainAuthorIds,
        'Một hoặc nhiều tác giả chính không tồn tại',
      );
      this.validateEntityIds(
        externalMainAuthors,
        createDto.externalMainAuthorIds,
        'Một hoặc nhiều tác giả chính ngoài học viện không tồn tại',
      );
      this.validateEntityIds(
        members,
        createDto.memberIds,
        'Một hoặc nhiều thành viên không tồn tại',
      );
      this.validateEntityIds(
        externalMembers,
        createDto.externalMemberIds,
        'Một hoặc nhiều thành viên ngoài học viện không tồn tại',
      );
      this.validateEntityIds(
        academicYears,
        createDto.academicYearIds,
        'Một hoặc nhiều năm học không tồn tại',
      );
      if (createDto.facultyDepartmentId && !facultyDepartment) {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message: 'Khoa/phòng ban không tồn tại',
        });
      }

      // Create entity
      const scientificResearch = this.scientificResearchRepository.create({
        name: createDto.name,
        typeId: createDto.typeId,
        mainAuthors,
        externalMainAuthors,
        members,
        externalMembers,
        academicYears,
        facultyDepartment: type.parent?.withFacultyDepartment
          ? (facultyDepartment ?? undefined)
          : undefined,
        dynamicFields: processedDynamicFields,
      });

      const saved =
        await this.scientificResearchRepository.save(scientificResearch);

      // Load relations for response
      return await this.scientificResearchRepository.findOne({
        where: { id: saved.id },
        relations: {
          type: true,
          mainAuthors: true,
          members: true,
          academicYears: true,
          facultyDepartment: true,
        },
      });
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof BadRequestException
      ) {
        throw error;
      }
      this.logger.error('Lỗi tạo nghiên cứu khoa học', error);
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Không thể tạo nghiên cứu khoa học',
      });
    }
  }

  /**
   * Validate entity IDs exist
   */
  private validateEntityIds<T extends { id: string }>(
    entities: T[],
    ids: string[] | undefined,
    errorMessage: string,
  ): void {
    if (ids?.length && entities.length !== ids.length) {
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: errorMessage,
      });
    }
  }

  async findAll(queryDto: QueryScientificResearchDto) {
    try {
      // Lấy danh sách nghiên cứu khoa học
      const {
        search,
        typeId,
        academicYearId,
        facultyDepartmentId,
        mainAuthorId,
        includeDeleted = false,
      } = queryDto;

      // Build base where conditions
      const baseWhere: FindOptionsWhere<ScientificResearchEntity> = {};
      if (search) baseWhere.name = ILike(`%${search}%`);
      if (facultyDepartmentId)
        baseWhere.facultyDepartmentId = facultyDepartmentId;
      if (academicYearId) baseWhere.academicYears = { id: academicYearId };
      if (mainAuthorId) baseWhere.mainAuthors = { id: mainAuthorId };

      // Find matching IDs (direct type or child type)
      const matchingItems = await this.scientificResearchRepository.find({
        where: [
          { ...baseWhere, typeId },
          { ...baseWhere, type: { parentId: typeId } },
        ],
        relations: { type: true },
        select: { id: true, type: { id: true, parentId: true } },
        withDeleted: includeDeleted,
      });

      if (matchingItems.length === 0) {
        return [];
      }

      // Load full data
      const data = await this.scientificResearchRepository.find({
        where: { id: In(matchingItems.map((item) => item.id)) },
        relations: {
          type: { parent: true },
          mainAuthors: true,
          externalMainAuthors: true,
          members: true,
          externalMembers: true,
          academicYears: true,
          facultyDepartment: true,
        },
        withDeleted: includeDeleted,
        select: {
          id: true,
          name: true,
          typeId: true,
          type: {
            id: true,
            name: true,
            parentId: true,
            parent: {
              id: true,
              name: true,
              withFacultyDepartment: true,
              divideEqually: true,
              dynamicFieldsSchema: true,
            },
            standardHours: true,
            divideEqually: true,
            withFacultyDepartment: true,
          },
          dynamicFields: true,
          mainAuthors: { id: true, fullName: true, code: true },
          externalMainAuthors: { id: true, fullName: true, code: true },
          members: { id: true, fullName: true, code: true },
          externalMembers: { id: true, fullName: true, code: true },
          academicYears: { id: true, yearCode: true },
          facultyDepartment: { id: true, name: true, code: true },
          createdAt: true,
          updatedAt: true,
        },
      });

      return this.groupByParentType(data);
    } catch (error) {
      this.logger.error('Lỗi lấy danh sách nghiên cứu khoa học', error);
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Không thể lấy danh sách nghiên cứu khoa học',
      });
    }
  }

  /**
   * Group scientific research items by parent type
   */
  private groupByParentType(data: ScientificResearchEntity[]) {
    const groupedMap = new Map<
      string,
      {
        id: string;
        name: string;
        withFacultyDepartment: boolean;
        divideEqually: boolean;
        dynamicFieldsSchema: DynamicFieldsSchema | null;
        data: ScientificResearchEntity[];
      }
    >();

    for (const item of data) {
      const parentType = item.type?.parent;
      if (!parentType) continue;

      if (!groupedMap.has(parentType.id)) {
        groupedMap.set(parentType.id, {
          id: parentType.id,
          name: parentType.name,
          withFacultyDepartment: parentType.withFacultyDepartment,
          divideEqually: parentType.divideEqually,
          dynamicFieldsSchema: parentType.dynamicFieldsSchema ?? null,
          data: [],
        });
      }

      groupedMap.get(parentType.id)!.data.push(item);
    }

    return Array.from(groupedMap.values());
  }

  async update(id: string, updateDto: UpdateScientificResearchDto) {
    try {
      const memberIds = new Set([
        ...(updateDto.memberIds ?? []),
        ...(updateDto.externalMemberIds ?? []),
        ...(updateDto.mainAuthorIds ?? []),
        ...(updateDto.externalMainAuthorIds ?? []),
      ]);

      if (
        memberIds.size !==
        (updateDto.memberIds?.length ?? 0) +
          (updateDto.externalMemberIds?.length ?? 0) +
          (updateDto.mainAuthorIds?.length ?? 0) +
          (updateDto.externalMainAuthorIds?.length ?? 0)
      ) {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message:
            'Danh sách thành viên không hợp lệ. Một thành viên không được xuất hiện nhiều lần',
        });
      }

      // Find existing entity
      const existing = await this.scientificResearchRepository.findOne({
        where: { id },
        relations: {
          type: { parent: true },
          mainAuthors: true,
          externalMainAuthors: true,
          members: true,
          externalMembers: true,
          academicYears: true,
          facultyDepartment: true,
        },
      });

      if (!existing) {
        throw new NotFoundException({
          statusCode: HttpStatus.NOT_FOUND,
          message: 'Không tìm thấy nghiên cứu khoa học',
        });
      }

      // If typeId is being updated, validate new type
      let type = existing.type;
      if (updateDto.typeId && updateDto.typeId !== existing.typeId) {
        const newType = await this.scientificResearchTypesRepository.findOne({
          where: { id: updateDto.typeId },
          relations: { parent: true },
        });

        if (!newType) {
          throw new NotFoundException({
            statusCode: HttpStatus.NOT_FOUND,
            message: 'Loại nghiên cứu khoa học không tồn tại',
          });
        }

        if (newType.level === 0) {
          throw new BadRequestException({
            statusCode: HttpStatus.BAD_REQUEST,
            message: 'Loại nghiên cứu khoa học không hợp lệ',
          });
        }

        type = newType;
      }

      // Handle facultyDepartmentId based on type settings
      let facultyDepartmentId = updateDto.facultyDepartmentId;
      if (type.parent?.withFacultyDepartment === false && facultyDepartmentId) {
        facultyDepartmentId = undefined;
      } else if (facultyDepartmentId === undefined) {
        // Keep existing if not provided
        facultyDepartmentId = existing.facultyDepartmentId;
      }

      // Validate and process dynamic fields if provided
      let processedDynamicFields = existing.dynamicFields;
      if (updateDto.dynamicFields !== undefined) {
        processedDynamicFields = validateAndProcessDynamicFields(
          updateDto.dynamicFields,
          type.parent?.dynamicFieldsSchema ?? null,
        );
      }

      // Load related entities if IDs are provided
      const [
        mainAuthors,
        externalMainAuthors,
        members,
        externalMembers,
        academicYears,
        facultyDepartment,
      ] = await Promise.all([
        updateDto.mainAuthorIds !== undefined
          ? updateDto.mainAuthorIds.length
            ? this.userRepository.find({
                where: { id: In(updateDto.mainAuthorIds) },
              })
            : Promise.resolve([])
          : Promise.resolve(existing.mainAuthors),
        updateDto.externalMainAuthorIds !== undefined
          ? updateDto.externalMainAuthorIds.length
            ? this.visitingLecturerRepository.find({
                where: { id: In(updateDto.externalMainAuthorIds) },
              })
            : Promise.resolve([])
          : Promise.resolve(existing.externalMainAuthors),
        updateDto.memberIds !== undefined
          ? updateDto.memberIds.length
            ? this.userRepository.find({
                where: { id: In(updateDto.memberIds) },
              })
            : Promise.resolve([])
          : Promise.resolve(existing.members),
        updateDto.externalMemberIds !== undefined
          ? updateDto.externalMemberIds.length
            ? this.visitingLecturerRepository.find({
                where: { id: In(updateDto.externalMemberIds) },
              })
            : Promise.resolve([])
          : Promise.resolve(existing.externalMembers),
        updateDto.academicYearIds !== undefined
          ? updateDto.academicYearIds.length
            ? this.academicYearRepository.find({
                where: { id: In(updateDto.academicYearIds) },
              })
            : Promise.resolve([])
          : Promise.resolve(existing.academicYears),
        facultyDepartmentId !== undefined
          ? facultyDepartmentId
            ? this.facultyDepartmentRepository.findOne({
                where: { id: facultyDepartmentId },
              })
            : Promise.resolve(null)
          : Promise.resolve(existing.facultyDepartment),
      ]);

      // Validate IDs if provided
      if (updateDto.mainAuthorIds !== undefined) {
        this.validateEntityIds(
          mainAuthors,
          updateDto.mainAuthorIds,
          'Một hoặc nhiều tác giả chính không tồn tại',
        );
      }
      if (updateDto.externalMainAuthorIds !== undefined) {
        this.validateEntityIds(
          externalMainAuthors,
          updateDto.externalMainAuthorIds,
          'Một hoặc nhiều tác giả chính ngoài học viện không tồn tại',
        );
      }
      if (updateDto.memberIds !== undefined) {
        this.validateEntityIds(
          members,
          updateDto.memberIds,
          'Một hoặc nhiều thành viên không tồn tại',
        );
      }
      if (updateDto.academicYearIds !== undefined) {
        this.validateEntityIds(
          academicYears,
          updateDto.academicYearIds,
          'Một hoặc nhiều năm học không tồn tại',
        );
      }
      if (facultyDepartmentId && !facultyDepartment) {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message: 'Khoa/phòng ban không tồn tại',
        });
      }

      // Update entity
      Object.assign(existing, {
        ...(updateDto.name !== undefined && { name: updateDto.name }),
        ...(updateDto.typeId !== undefined && { typeId: updateDto.typeId }),
        mainAuthors,
        externalMainAuthors,
        members,
        academicYears,
        facultyDepartment: type.parent?.withFacultyDepartment
          ? (facultyDepartment ?? undefined)
          : undefined,
        externalMembers,
        dynamicFields: processedDynamicFields,
      });

      await this.scientificResearchRepository.save(existing);

      // Load relations for response
      return {
        message: 'Cập nhật nghiên cứu khoa học thành công',
      };
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof BadRequestException
      ) {
        throw error;
      }
      this.logger.error('Lỗi cập nhật nghiên cứu khoa học', error);
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Không thể cập nhật nghiên cứu khoa học',
      });
    }
  }

  async remove(id: string) {
    try {
      const item = await this.scientificResearchRepository.findOne({
        where: { id },
      });

      if (!item) {
        throw new NotFoundException({
          statusCode: HttpStatus.NOT_FOUND,
          message: 'Không tìm thấy nghiên cứu khoa học',
        });
      }

      await this.scientificResearchRepository.softRemove(item);

      return {
        statusCode: HttpStatus.OK,
        message: 'Xóa nghiên cứu khoa học thành công',
      };
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      this.logger.error('Lỗi xóa nghiên cứu khoa học', error);
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Không thể xóa nghiên cứu khoa học',
      });
    }
  }

  /**
   * Thống kê NCKH
   */
  async getStats(queryDto: GetStatsScientificResearchDto) {
    try {
      const { statsType } = queryDto;

      switch (statsType) {
        case StatsScientificRearchType.TYPE:
          return this.getStatsByType(queryDto);
        case StatsScientificRearchType.FACULTY_DEPARTMENT:
          return this.getStatsByFacultyDepartment(queryDto);
        case StatsScientificRearchType.USER:
          return this.getStatsByUser(queryDto);
        case StatsScientificRearchType.EXTERNAL_USER:
          return this.getStatsByExternalUser(queryDto);
        case StatsScientificRearchType.ALL_PARTICIPANTS:
          return this.getStatsByAllParticipants(queryDto);
        default:
          throw new BadRequestException({
            statusCode: HttpStatus.BAD_REQUEST,
            message: 'Loại thống kê không hợp lệ',
          });
      }
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof BadRequestException
      ) {
        throw error;
      }
      this.logger.error('Lỗi thống kê NCKH', error);
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Không thể thống kê NCKH',
      });
    }
  }

  private async getStatsByFacultyDepartment(
    queryDto: GetStatsScientificResearchDto,
  ) {
    try {
      const { academicYearId, facultyDepartmentId } = queryDto;

      const queryBuilder = new ScientificResearchQueryBuilder(this.dataSource, {
        academicYearId,
      });

      const result = await queryBuilder.getStatsByFacultyDepartment();

      return result;
    } catch (error) {
      this.logger.error('Lỗi thống kê NCKH', error);
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Không thể thống kê NCKH',
      });
    }
  }

  private async getStatsByType(queryDto: GetStatsScientificResearchDto) {
    try {
      const { academicYearId, facultyDepartmentId, typeId } = queryDto;

      const queryBuilder = new ScientificResearchQueryBuilder(this.dataSource, {
        academicYearId,
        facultyDepartmentId,
        typeId,
      });

      const result = await queryBuilder.getDetailedStatsByType();

      return result;
    } catch (error) {
      this.logger.error('Lỗi thống kê NCKH theo loại', error);
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Không thể thống kê NCKH theo loại',
      });
    }
  }

  /**
   * Thống kê giờ chuẩn theo người dùng trong học viện
   * Nếu có userId: trả về chi tiết giờ chuẩn từng đề tài của user đó
   * Nếu không có userId: trả về tổng hợp giờ chuẩn của tất cả user
   */
  private async getStatsByUser(queryDto: GetStatsScientificResearchDto) {
    try {
      const { academicYearId, facultyDepartmentId, typeId, userId } = queryDto;

      const queryBuilder = new ScientificResearchQueryBuilder(this.dataSource, {
        academicYearId,
        facultyDepartmentId,
        typeId,
      });

      if (userId) {
        // Lấy chi tiết giờ chuẩn từng đề tài của user
        const details = await queryBuilder.getStandardHoursForUser(userId);
        const summary = await queryBuilder.getTotalStandardHoursForUser(userId);

        return {
          summary,
          details,
        };
      }

      // Lấy tổng hợp giờ chuẩn của tất cả user trong học viện kèm danh sách NCKH
      const result = await queryBuilder.getResearchListByUser();

      return result;
    } catch (error) {
      this.logger.error('Lỗi thống kê NCKH theo người dùng', error);
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Không thể thống kê NCKH theo người dùng',
      });
    }
  }

  /**
   * Thống kê giờ chuẩn theo visiting lecturer (ngoài học viện)
   * Nếu có visitingLecturerId: trả về chi tiết giờ chuẩn từng đề tài
   * Nếu không có visitingLecturerId: trả về tổng hợp giờ chuẩn của tất cả visiting lecturer
   */
  private async getStatsByExternalUser(
    queryDto: GetStatsScientificResearchDto,
  ) {
    try {
      const {
        academicYearId,
        facultyDepartmentId,
        typeId,
        visitingLecturerId,
      } = queryDto;

      const queryBuilder = new ScientificResearchQueryBuilder(this.dataSource, {
        academicYearId,
        facultyDepartmentId,
        typeId,
      });

      if (visitingLecturerId) {
        // Lấy chi tiết giờ chuẩn từng đề tài của visiting lecturer
        const details =
          await queryBuilder.getStandardHoursForExternalUser(
            visitingLecturerId,
          );
        const summary =
          await queryBuilder.getTotalStandardHoursForExternalUser(
            visitingLecturerId,
          );

        return {
          summary,
          details,
        };
      }

      // Lấy tổng hợp giờ chuẩn của tất cả visiting lecturer kèm danh sách NCKH
      const result = await queryBuilder.getResearchListByExternalUser();

      return result;
    } catch (error) {
      this.logger.error('Lỗi thống kê NCKH theo khách mời', error);
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Không thể thống kê NCKH theo khách mời',
      });
    }
  }

  /**
   * Thống kê giờ chuẩn của tất cả thành viên (cả trong và ngoài học viện)
   */
  private async getStatsByAllParticipants(
    queryDto: GetStatsScientificResearchDto,
  ) {
    try {
      const { academicYearId, facultyDepartmentId, typeId } = queryDto;

      const queryBuilder = new ScientificResearchQueryBuilder(this.dataSource, {
        academicYearId,
        facultyDepartmentId,
        typeId,
      });

      const result =
        await queryBuilder.getStandardHoursStatsByAllParticipants();

      return result;
    } catch (error) {
      this.logger.error('Lỗi thống kê NCKH theo tất cả thành viên', error);
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Không thể thống kê NCKH theo tất cả thành viên',
      });
    }
  }
}
