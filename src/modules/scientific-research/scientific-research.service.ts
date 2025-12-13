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
import { FindOptionsWhere, ILike, In, Repository } from 'typeorm';
import {
  CreateScientificResearchDto,
  QueryScientificResearchDto,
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

  /**
   * Get root type (level 0) to get dynamic fields schema
   */
  private async getRootType(
    type: ScientificResearchTypesEntity,
  ): Promise<ScientificResearchTypesEntity> {
    if (type.level === 0) {
      return type;
    }

    // Load parent recursively until we find level 0
    let currentType = type;
    while (currentType.level !== 0 && currentType.parentId) {
      const parent = await this.scientificResearchTypesRepository.findOne({
        where: { id: currentType.parentId },
        relations: {
          parent: true,
        },
      });
      if (!parent) {
        break;
      }
      currentType = parent;
    }

    return currentType;
  }

  /**
   * Validate and process dynamic fields according to schema
   */
  private validateAndProcessDynamicFields(
    dynamicFields: Record<string, any> | undefined,
    schema: DynamicFieldsSchema,
  ): Record<string, any> | undefined {
    // If no schema, return dynamicFields as is (or undefined)
    if (!schema || Object.keys(schema).length === 0) {
      if (dynamicFields && Object.keys(dynamicFields).length > 0) {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message: 'Loại nghiên cứu này không hỗ trợ dynamic fields',
        });
      }
      return undefined;
    }

    // If no dynamicFields provided, check required fields
    if (!dynamicFields || Object.keys(dynamicFields).length === 0) {
      const requiredFields = Object.entries(schema)
        .filter(([_, def]) => def.required)
        .map(([key]) => key);

      if (requiredFields.length > 0) {
        const fieldLabels = requiredFields
          .map((key) => `${schema[key].label} (${key})`)
          .join(', ');
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message: `Các trường bắt buộc chưa được cung cấp: ${fieldLabels}`,
        });
      }
      return undefined;
    }

    const processedFields: Record<string, any> = {};

    // Validate and process each field
    for (const [fieldName, fieldDef] of Object.entries(schema)) {
      const value = dynamicFields[fieldName];

      // Check required fields
      if (fieldDef.required) {
        if (value === null || value === undefined) {
          throw new BadRequestException({
            statusCode: HttpStatus.BAD_REQUEST,
            message: `Trường bắt buộc "${fieldDef.label}" (${fieldName}) chưa được cung cấp`,
          });
        }
      }

      // If value provided, validate and process
      if (value !== null && value !== undefined) {
        // Type validation
        this.validateFieldType(fieldName, value, fieldDef);

        // Use defaultValue if value is not provided and defaultValue exists
        processedFields[fieldName] = value;
      } else if (fieldDef.defaultValue !== undefined) {
        // Use default value if provided
        processedFields[fieldName] = fieldDef.defaultValue;
      }
    }

    // Check for unknown fields
    for (const fieldName of Object.keys(dynamicFields)) {
      if (!(fieldName in schema)) {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message: `Trường "${fieldName}" không được định nghĩa trong schema của loại nghiên cứu này`,
        });
      }
    }

    return Object.keys(processedFields).length > 0
      ? processedFields
      : undefined;
  }

  /**
   * Validate field type and value
   */
  private validateFieldType(
    fieldName: string,
    value: any,
    fieldDef: {
      type: 'string' | 'number' | 'date' | 'boolean' | 'array' | 'object';
      label: string;
      validation?: {
        min?: number;
        max?: number;
        pattern?: string;
        enum?: any[];
      };
    },
  ): void {
    const actualType = typeof value;

    switch (fieldDef.type) {
      case 'string':
        if (actualType !== 'string') {
          throw new BadRequestException({
            statusCode: HttpStatus.BAD_REQUEST,
            message: `Trường "${fieldDef.label}" phải là kiểu string`,
          });
        }
        if (fieldDef.validation?.pattern) {
          const regex = new RegExp(fieldDef.validation.pattern);
          if (!regex.test(value)) {
            throw new BadRequestException({
              statusCode: HttpStatus.BAD_REQUEST,
              message: `Trường "${fieldDef.label}" không đúng định dạng`,
            });
          }
        }
        if (
          fieldDef.validation?.enum &&
          !fieldDef.validation.enum.includes(value)
        ) {
          throw new BadRequestException({
            statusCode: HttpStatus.BAD_REQUEST,
            message: `Trường "${fieldDef.label}" phải là một trong các giá trị: ${fieldDef.validation.enum.join(', ')}`,
          });
        }
        break;
      case 'number':
        if (actualType !== 'number') {
          throw new BadRequestException({
            statusCode: HttpStatus.BAD_REQUEST,
            message: `Trường "${fieldDef.label}" phải là kiểu number`,
          });
        }
        if (
          fieldDef.validation?.min !== undefined &&
          value < fieldDef.validation.min
        ) {
          throw new BadRequestException({
            statusCode: HttpStatus.BAD_REQUEST,
            message: `Trường "${fieldDef.label}" phải lớn hơn hoặc bằng ${fieldDef.validation.min}`,
          });
        }
        if (
          fieldDef.validation?.max !== undefined &&
          value > fieldDef.validation.max
        ) {
          throw new BadRequestException({
            statusCode: HttpStatus.BAD_REQUEST,
            message: `Trường "${fieldDef.label}" phải nhỏ hơn hoặc bằng ${fieldDef.validation.max}`,
          });
        }
        break;
      case 'boolean':
        if (actualType !== 'boolean') {
          throw new BadRequestException({
            statusCode: HttpStatus.BAD_REQUEST,
            message: `Trường "${fieldDef.label}" phải là kiểu boolean`,
          });
        }
        break;
      case 'date':
        // Can be string (ISO date) or Date object
        if (actualType !== 'string' && !(value instanceof Date)) {
          throw new BadRequestException({
            statusCode: HttpStatus.BAD_REQUEST,
            message: `Trường "${fieldDef.label}" phải là kiểu date`,
          });
        }
        break;
      case 'array':
        if (!Array.isArray(value)) {
          throw new BadRequestException({
            statusCode: HttpStatus.BAD_REQUEST,
            message: `Trường "${fieldDef.label}" phải là kiểu array`,
          });
        }
        break;
      case 'object':
        if (actualType !== 'object' || Array.isArray(value)) {
          throw new BadRequestException({
            statusCode: HttpStatus.BAD_REQUEST,
            message: `Trường "${fieldDef.label}" phải là kiểu object`,
          });
        }
        break;
    }
  }

  async create(createDto: CreateScientificResearchDto) {
    try {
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

      // Validate and process dynamic fields
      const processedDynamicFields = this.validateAndProcessDynamicFields(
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
      if (
        createDto.mainAuthorIds?.length &&
        mainAuthors.length !== createDto.mainAuthorIds.length
      ) {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message: 'Một hoặc nhiều tác giả chính không tồn tại',
        });
      }

      if (
        createDto.memberIds?.length &&
        members.length !== createDto.memberIds.length
      ) {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message: 'Một hoặc nhiều thành viên không tồn tại',
        });
      }

      if (
        createDto.academicYearIds?.length &&
        academicYears.length !== createDto.academicYearIds.length
      ) {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message: 'Một hoặc nhiều năm học không tồn tại',
        });
      }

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
        decisionNumber: createDto.decisionNumber,
        mainAuthors,
        externalMainAuthors: createDto.externalMainAuthors,
        members,
        academicYears,
        facultyDepartment: facultyDepartment ?? undefined,
        externalMembers: createDto.externalMembers,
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

  async findAll(queryDto: QueryScientificResearchDto) {
    try {
      const {
        page = 1,
        limit = 10,
        search,
        typeId,
        academicYearId,
        facultyDepartmentId,
        mainAuthorId,
        includeDeleted = false,
      } = queryDto;
      const skip = (page - 1) * limit;

      // Build where conditions
      const whereConditions: FindOptionsWhere<ScientificResearchEntity> = {};

      if (search) {
        whereConditions.name = ILike(`%${search}%`);
      }

      if (typeId) {
        whereConditions.typeId = typeId;
      }

      if (facultyDepartmentId) {
        whereConditions.facultyDepartmentId = facultyDepartmentId;
      }

      if (academicYearId) {
        whereConditions.academicYears = {
          id: academicYearId,
        };
      }

      if (mainAuthorId) {
        whereConditions.mainAuthors = {
          id: mainAuthorId,
        };
      }

      const [data, total] =
        await this.scientificResearchRepository.findAndCount({
          where: whereConditions,
          relations: {
            type: {
              parent: true,
            },
            mainAuthors: true,
            members: true,
            academicYears: true,
            facultyDepartment: true,
          },
          take: limit,
          skip,
          order: {
            createdAt: 'DESC',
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
                dynamicFieldsSchema: true,
              },
              standardHours: true,
              divideEqually: true,
              withFacultyDepartment: true,
            },
            dynamicFields: true,
            externalMainAuthors: true,
            externalMembers: true,
            mainAuthors: {
              id: true,
              fullName: true,
              code: true,
            },
            members: {
              id: true,
              fullName: true,
              code: true,
            },
            academicYears: {
              id: true,
              yearCode: true,
            },
            facultyDepartment: {
              id: true,
              name: true,
              code: true,
            },
            decisionNumber: true,
            result: true,
            createdAt: true,
            updatedAt: true,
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
      this.logger.error('Lỗi lấy danh sách nghiên cứu khoa học', error);
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Không thể lấy danh sách nghiên cứu khoa học',
      });
    }
  }
}
