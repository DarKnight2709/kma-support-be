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

      // Kiểm tra trùng lặp giữa mainAuthorIds và memberIds
      const internalIds = new Set([
        ...(createDto.mainAuthorIds ?? []),
        ...(createDto.memberIds ?? []),
      ]);

      if (
        internalIds.size !==
        (createDto.mainAuthorIds?.length ?? 0) +
          (createDto.memberIds?.length ?? 0)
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
      const [mainAuthors, members, academicYears, facultyDepartment] =
        await Promise.all([
          createDto.mainAuthorIds?.length
            ? this.userRepository.find({
                where: { id: In(createDto.mainAuthorIds) },
              })
            : Promise.resolve([]),
          createDto.memberIds?.length
            ? this.userRepository.find({
                where: { id: In(createDto.memberIds) },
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
        members,
        createDto.memberIds,
        'Một hoặc nhiều thành viên không tồn tại',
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
      if (academicYears.length === 0) {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message: 'Danh sách năm học không được để trống',
        });
      }
      if (
        type.parent?.withFacultyDepartment === true &&
        (!createDto.facultyDepartmentId || !facultyDepartment)
      ) {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message: 'Khoa/phòng ban không được để trống',
        });
      }

      if ([...mainAuthors, ...members].length === 0) {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message: 'Phải có ít nhất 1 thành viên thuộc học viện',
        });
      }

      // Validate external main authors và external members các thành viên không được trùng nhau cả tên và đơn vị làm việc
      const externalMainAuthors = createDto.externalMainAuthors ?? [];
      const externalMembers = createDto.externalMembers ?? [];
      const externalAuthors = [...externalMainAuthors, ...externalMembers];
      const externalAuthorsSet = new Set(
        externalAuthors.map(
          (author) => `${author.fullName}-${author.workUnit}`,
        ),
      );
      if (externalAuthorsSet.size !== externalAuthors.length) {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message: 'Các tác giả chính ngoài học viện không được trùng nhau',
        });
      }

      // Create entity
      const scientificResearch = this.scientificResearchRepository.create({
        name: createDto.name,
        typeId: createDto.typeId,
        mainAuthors,
        externalMainAuthors: createDto.externalMainAuthors ?? [],
        members,
        externalMembers: createDto.externalMembers ?? [],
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
        memberId,
        includeDeleted = false,
      } = queryDto;

      // Build base where conditions
      const baseWhere: FindOptionsWhere<ScientificResearchEntity> = {};
      if (search) baseWhere.name = ILike(`%${search}%`);
      if (facultyDepartmentId)
        baseWhere.facultyDepartmentId = facultyDepartmentId;
      if (academicYearId) baseWhere.academicYears = { id: academicYearId };

      // Find matching IDs (direct type or child type)
      const matchingItems = await this.scientificResearchRepository.find({
        where: [
          {
            ...baseWhere,
            typeId,
            ...(memberId && { members: { id: memberId } }),
          },
          {
            ...baseWhere,
            ...(typeId && { type: { parentId: typeId } }),
            ...(memberId && { members: { id: memberId } }),
          },
          {
            ...baseWhere,
            typeId,
            ...(memberId && { mainAuthors: { id: memberId } }),
          },
          {
            ...baseWhere,
            ...(typeId && { type: { parentId: typeId } }),
            ...(memberId && { mainAuthors: { id: memberId } }),
          },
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
          members: true,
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
          externalMainAuthors: true,
          externalMembers: true,
          mainAuthors: { id: true, fullName: true, code: true },
          members: { id: true, fullName: true, code: true },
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
      // Kiểm tra trùng lặp giữa mainAuthorIds và memberIds
      const internalIds = new Set([
        ...(updateDto.mainAuthorIds ?? []),
        ...(updateDto.memberIds ?? []),
      ]);

      if (
        internalIds.size !==
        (updateDto.mainAuthorIds?.length ?? 0) +
          (updateDto.memberIds?.length ?? 0)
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
          members: true,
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
      if (type.parent?.withFacultyDepartment === false) {
        facultyDepartmentId = undefined;
      } else if (
        type.parent?.withFacultyDepartment === true &&
        !facultyDepartmentId
      ) {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message: 'Khoa/phòng ban không được để trống',
        });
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
      const [mainAuthors, members, academicYears, facultyDepartment] =
        await Promise.all([
          updateDto.mainAuthorIds !== undefined
            ? updateDto.mainAuthorIds.length
              ? this.userRepository.find({
                  where: { id: In(updateDto.mainAuthorIds) },
                })
              : Promise.resolve([])
            : Promise.resolve(existing.mainAuthors),
          updateDto.memberIds !== undefined
            ? updateDto.memberIds.length
              ? this.userRepository.find({
                  where: { id: In(updateDto.memberIds) },
                })
              : Promise.resolve([])
            : Promise.resolve(existing.members),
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
      if (
        type.parent?.withFacultyDepartment === true &&
        (!facultyDepartmentId || !facultyDepartment)
      ) {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message: 'Khoa/phòng ban không được để trống',
        });
      }
      if (academicYears.length === 0) {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message: 'Danh sách năm học không được để trống',
        });
      }
      if ([...mainAuthors, ...members].length === 0) {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message: 'Phải có ít nhất 1 thành viên thuộc học viện',
        });
      }

      // Validate external main authors và external members các thành viên không được trùng nhau cả tên và đơn vị làm việc
      const externalMainAuthors = updateDto.externalMainAuthors ?? [];
      const externalMembers = updateDto.externalMembers ?? [];
      const externalAuthors = [...externalMainAuthors, ...externalMembers];
      const externalAuthorsSet = new Set(
        externalAuthors.map(
          (author) => `${author.fullName}-${author.workUnit}`,
        ),
      );
      if (externalAuthorsSet.size !== externalAuthors.length) {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message: 'Các tác giả chính ngoài học viện không được trùng nhau',
        });
      }

      // Update entity
      Object.assign(existing, {
        ...(updateDto.name !== undefined && { name: updateDto.name }),
        ...(updateDto.typeId !== undefined && { typeId: updateDto.typeId }),
        mainAuthors,
        externalMainAuthors: updateDto.externalMainAuthors ?? [],
        members,
        externalMembers: updateDto.externalMembers ?? [],
        academicYears,
        facultyDepartment: type.parent?.withFacultyDepartment
          ? (facultyDepartment ?? undefined)
          : undefined,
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
}
