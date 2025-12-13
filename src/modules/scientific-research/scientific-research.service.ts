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
import { validateAndProcessDynamicFields } from 'src/shared/utils/dynamic-fields.validator';
import { FindOptionsWhere, ILike, In, Repository } from 'typeorm';
import {
  CreateScientificResearchDto,
  QueryScientificResearchDto,
  ScientificResearchMember,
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

      // Create entity
      const scientificResearch = this.scientificResearchRepository.create({
        name: createDto.name,
        typeId: createDto.typeId,
        mainAuthors,
        externalMainAuthors: this.normalizeExternalPerson(
          createDto.externalMainAuthors ?? [],
        ),
        members,
        academicYears,
        facultyDepartment: facultyDepartment ?? undefined,
        externalMembers: this.normalizeExternalPerson(
          createDto.externalMembers ?? [],
        ),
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

  /**
   * Normalize external person list by removing duplicates
   */
  private normalizeExternalPerson(
    person: ScientificResearchMember[],
  ): ScientificResearchMember[] {
    const normalized = new Map<string, ScientificResearchMember>();

    for (const item of person) {
      const key = `${item.fullName.trim().toLowerCase()}-${item.workUnit.trim().toLowerCase()}`;
      if (!normalized.has(key)) {
        normalized.set(key, item);
      }
    }

    return Array.from(normalized.values());
  }

  async findAll(queryDto: QueryScientificResearchDto) {
    try {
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
          result: true,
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
        externalMainAuthors:
          updateDto.externalMainAuthors !== undefined
            ? this.normalizeExternalPerson(updateDto.externalMainAuthors ?? [])
            : existing.externalMainAuthors,
        members,
        academicYears,
        facultyDepartment: facultyDepartment ?? undefined,
        externalMembers:
          updateDto.externalMembers !== undefined
            ? this.normalizeExternalPerson(updateDto.externalMembers ?? [])
            : existing.externalMembers,
        dynamicFields: processedDynamicFields,
      });

      const saved = await this.scientificResearchRepository.save(existing);

      // Load relations for response
      return await this.scientificResearchRepository.findOne({
        where: { id: saved.id },
        relations: {
          type: { parent: true },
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
}
