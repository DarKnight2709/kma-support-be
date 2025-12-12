import {
  BadRequestException,
  ConflictException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ScientificResearchTypesEntity } from 'src/database/entities/scientific-research-types.entity';
import { DataSource, QueryFailedError, TreeRepository } from 'typeorm';
import { CreateScientificResearchTypeDto } from './dto/create-scientific-research-type.dto';
import { UpdateScientificResearchTypeDto } from './dto/update-scientific-research-type.dto';

@Injectable()
export class ScientificResearchTypesService {
  private readonly logger = new Logger(ScientificResearchTypesService.name);

  constructor(
    @InjectRepository(ScientificResearchTypesEntity)
    private readonly scientificResearchTypesRepository: TreeRepository<ScientificResearchTypesEntity>,
    private readonly dataSource: DataSource,
  ) {}

  async create(createDto: CreateScientificResearchTypeDto) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const { items } = createDto;

      // Kiểm tra trùng tên trong cùng level
      const names = items.map((item) => item.name.trim().toLowerCase());
      const duplicates = names.filter(
        (name, index) => names.indexOf(name) !== index,
      );
      if (duplicates.length > 0) {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message: `Tên loại nghiên cứu bị trùng lặp: ${duplicates.join(', ')}`,
        });
      }

      // Kiểm tra tên đã tồn tại trong database
      const existingNames = await queryRunner.manager.find(
        ScientificResearchTypesEntity,
        {
          where: items.map((item) => ({ name: item.name.trim() })),
          withDeleted: false,
        },
      );

      if (existingNames.length > 0) {
        throw new ConflictException({
          statusCode: HttpStatus.CONFLICT,
          message: `Các loại nghiên cứu đã tồn tại: ${existingNames.map((e) => e.name).join(', ')}`,
        });
      }

      // Lấy danh sách parentId duy nhất
      const parentIds = [
        ...new Set<string>(
          items
            .map((item) => item.parentId ?? '')
            .filter((id) => id !== undefined && id !== null && id !== ''),
        ),
      ];

      let parents: ScientificResearchTypesEntity[] = [];

      // Kiểm tra tất cả parentId có tồn tại không
      if (parentIds.length > 0) {
        parents = await queryRunner.manager.findBy(
          ScientificResearchTypesEntity,
          parentIds.map((id) => ({ id })),
        );

        if (parents.length !== parentIds.length) {
          const foundIds = parents.map((p) => p.id);
          const notFoundIds = parentIds.filter((id) =>
            id ? !foundIds.includes(id) : false,
          );
          throw new NotFoundException({
            statusCode: HttpStatus.NOT_FOUND,
            message: `Không tìm thấy loại cha với ID: ${notFoundIds.join(', ')}`,
          });
        }

        // Kiểm tra tất cả parent phải là level 0
        const invalidParents = parents.filter((p) => p.level !== 0);
        if (invalidParents.length > 0) {
          throw new BadRequestException({
            statusCode: HttpStatus.BAD_REQUEST,
            message: `Loại cha phải là level 0. ID không hợp lệ: ${invalidParents.map((p) => p.id).join(', ')}`,
          });
        }
      }

      // Tạo các entity
      const createdItems: ScientificResearchTypesEntity[] = [];

      for (const item of items) {
        // Tự động xác định level dựa trên parentId
        const level = item.parentId ? 1 : 0;

        // Validate dynamicFieldsSchema chỉ cho phép với level 0
        if (
          item.dynamicFieldsSchema !== undefined &&
          item.dynamicFieldsSchema !== null
        ) {
          if (level !== 0) {
            throw new BadRequestException({
              statusCode: HttpStatus.BAD_REQUEST,
              message:
                'Chỉ các loại nghiên cứu khoa học level 0 mới có thể có dynamic fields schema',
            });
          }
          // Validate schema structure
          this.validateDynamicFieldsSchema(item.dynamicFieldsSchema);
        }

        const entity = queryRunner.manager.create(
          ScientificResearchTypesEntity,
          {
            name: item.name.trim(),
            withFacultyDepartment: item.withFacultyDepartment ?? false,
            divideEqually: item.divideEqually ?? false,
            standardHours: item.standardHours,
            level: level,
            parent: parents.find((p) => p.id === item.parentId),
            dynamicFieldsSchema: item.dynamicFieldsSchema,
          },
        );

        const saved = await queryRunner.manager.save(
          ScientificResearchTypesEntity,
          entity,
        );
        createdItems.push(saved);
      }

      await queryRunner.commitTransaction();

      return {
        statusCode: HttpStatus.CREATED,
        message: 'Tạo loại nghiên cứu khoa học thành công',
        data: createdItems,
      };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      this.logger.error('Lỗi tạo loại nghiên cứu khoa học', error);

      if (
        error instanceof BadRequestException ||
        error instanceof ConflictException ||
        error instanceof NotFoundException
      ) {
        throw error;
      }

      if (error instanceof QueryFailedError) {
        throw new ConflictException({
          statusCode: HttpStatus.CONFLICT,
          message:
            'Loại nghiên cứu khoa học đã tồn tại hoặc dữ liệu không hợp lệ',
        });
      }

      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Không thể tạo loại nghiên cứu khoa học',
      });
    } finally {
      await queryRunner.release();
    }
  }

  async findAll() {
    try {
      const trees = await this.scientificResearchTypesRepository.findTrees({
        depth: 2,
      });
      return {
        statusCode: HttpStatus.OK,
        message: 'Lấy danh sách loại nghiên cứu khoa học thành công',
        data: trees,
      };
    } catch (error) {
      this.logger.error('Lỗi lấy danh sách loại nghiên cứu khoa học', error);
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Không thể lấy danh sách loại nghiên cứu khoa học',
      });
    }
  }

  async update(id: string, updateDto: UpdateScientificResearchTypeDto) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const item = await queryRunner.manager.findOne(
        ScientificResearchTypesEntity,
        {
          where: { id },
          relations: ['children'],
        },
      );

      if (!item) {
        throw new NotFoundException({
          statusCode: HttpStatus.NOT_FOUND,
          message: 'Không tìm thấy loại nghiên cứu khoa học',
        });
      }

      // Kiểm tra trùng tên
      if (updateDto.name) {
        const existingName = await queryRunner.manager.findOne(
          ScientificResearchTypesEntity,
          {
            where: { name: updateDto.name.trim() },
          },
        );

        if (existingName && existingName.id !== id) {
          throw new ConflictException({
            statusCode: HttpStatus.CONFLICT,
            message: 'Tên loại nghiên cứu khoa học đã tồn tại',
          });
        }
      }

      // Kiểm tra parentId
      if (updateDto.parentId && updateDto.parentId !== item.parentId) {
        const parent = await queryRunner.manager.findOne(
          ScientificResearchTypesEntity,
          {
            where: { id: updateDto.parentId },
          },
        );

        if (!parent) {
          throw new NotFoundException({
            statusCode: HttpStatus.NOT_FOUND,
            message: 'Không tìm thấy loại cha',
          });
        }

        if (parent.level !== 0) {
          throw new BadRequestException({
            statusCode: HttpStatus.BAD_REQUEST,
            message: 'Loại cha phải là level 0',
          });
        }

        item.parent = parent;
        item.level = parent ? 1 : 0;
      }

      // Validate và cập nhật dynamicFieldsSchema (chỉ cho phép với level 0)
      if (
        updateDto.dynamicFieldsSchema !== undefined &&
        updateDto.dynamicFieldsSchema !== null
      ) {
        if (item.level !== 0) {
          throw new BadRequestException({
            statusCode: HttpStatus.BAD_REQUEST,
            message:
              'Chỉ các loại nghiên cứu khoa học level 0 mới có thể có dynamic fields schema',
          });
        }
        // Validate schema structure
        this.validateDynamicFieldsSchema(updateDto.dynamicFieldsSchema);
        item.dynamicFieldsSchema = updateDto.dynamicFieldsSchema;
      }

      // Cập nhật
      if (updateDto.name !== undefined) {
        item.name = updateDto.name.trim();
      }
      if (updateDto.withFacultyDepartment !== undefined) {
        item.withFacultyDepartment = updateDto.withFacultyDepartment;
      }
      if (updateDto.divideEqually !== undefined) {
        item.divideEqually = updateDto.divideEqually;
      }
      if (updateDto.standardHours !== undefined) {
        item.standardHours = updateDto.standardHours;
      }

      const updated = await queryRunner.manager.save(
        ScientificResearchTypesEntity,
        item,
      );

      await queryRunner.commitTransaction();

      return {
        statusCode: HttpStatus.OK,
        message: 'Cập nhật loại nghiên cứu khoa học thành công',
        data: updated,
      };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      this.logger.error('Lỗi cập nhật loại nghiên cứu khoa học', error);

      if (
        error instanceof BadRequestException ||
        error instanceof ConflictException ||
        error instanceof NotFoundException
      ) {
        throw error;
      }

      if (error instanceof QueryFailedError) {
        throw new ConflictException({
          statusCode: HttpStatus.CONFLICT,
          message: 'Tên loại nghiên cứu khoa học đã tồn tại',
        });
      }

      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Không thể cập nhật loại nghiên cứu khoa học',
      });
    } finally {
      await queryRunner.release();
    }
  }

  async remove(id: string) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const item = await queryRunner.manager.findOne(
        ScientificResearchTypesEntity,
        {
          where: { id },
          relations: ['children'],
        },
      );

      if (!item) {
        throw new NotFoundException({
          statusCode: HttpStatus.NOT_FOUND,
          message: 'Không tìm thấy loại nghiên cứu khoa học',
        });
      }

      // Kiểm tra có children không
      if (item.children && item.children.length > 0) {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message:
            'Không thể xóa loại nghiên cứu khoa học đang có loại con. Vui lòng xóa các loại con trước.',
        });
      }

      await queryRunner.manager.softRemove(ScientificResearchTypesEntity, item);

      await queryRunner.commitTransaction();

      return {
        statusCode: HttpStatus.OK,
        message: 'Xóa loại nghiên cứu khoa học thành công',
      };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      this.logger.error('Lỗi xóa loại nghiên cứu khoa học', error);

      if (
        error instanceof NotFoundException ||
        error instanceof BadRequestException
      ) {
        throw error;
      }

      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Không thể xóa loại nghiên cứu khoa học',
      });
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Validate dynamic fields schema structure
   */
  private validateDynamicFieldsSchema(schema: Record<string, any>): void {
    if (!schema || typeof schema !== 'object') {
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Schema phải là một object',
      });
    }

    const validTypes = [
      'string',
      'number',
      'date',
      'boolean',
      'array',
      'object',
    ];

    for (const [fieldName, fieldDef] of Object.entries(schema)) {
      if (!fieldDef || typeof fieldDef !== 'object') {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message: `Field "${fieldName}" phải là một object`,
        });
      }

      // Validate type
      if (!fieldDef.type || !validTypes.includes(fieldDef.type)) {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message: `Field "${fieldName}" có type không hợp lệ. Type phải là một trong: ${validTypes.join(', ')}`,
        });
      }

      // Validate label
      if (!fieldDef.label || typeof fieldDef.label !== 'string') {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message: `Field "${fieldName}" phải có label là string`,
        });
      }

      // Validate required (optional, but must be boolean if provided)
      if (
        fieldDef.required !== undefined &&
        typeof fieldDef.required !== 'boolean'
      ) {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message: `Field "${fieldName}" có required phải là boolean`,
        });
      }

      // Validate description (optional, but must be string if provided)
      if (
        fieldDef.description !== undefined &&
        typeof fieldDef.description !== 'string'
      ) {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message: `Field "${fieldName}" có description phải là string`,
        });
      }

      // Validate validation object
      if (fieldDef.validation !== undefined) {
        if (typeof fieldDef.validation !== 'object') {
          throw new BadRequestException({
            statusCode: HttpStatus.BAD_REQUEST,
            message: `Field "${fieldName}" có validation phải là object`,
          });
        }

        // Validate min/max for number type
        if (fieldDef.type === 'number') {
          if (
            fieldDef.validation.min !== undefined &&
            typeof fieldDef.validation.min !== 'number'
          ) {
            throw new BadRequestException({
              statusCode: HttpStatus.BAD_REQUEST,
              message: `Field "${fieldName}" có validation.min phải là number`,
            });
          }
          if (
            fieldDef.validation.max !== undefined &&
            typeof fieldDef.validation.max !== 'number'
          ) {
            throw new BadRequestException({
              statusCode: HttpStatus.BAD_REQUEST,
              message: `Field "${fieldName}" có validation.max phải là number`,
            });
          }
          if (
            fieldDef.validation.min !== undefined &&
            fieldDef.validation.max !== undefined &&
            fieldDef.validation.min > fieldDef.validation.max
          ) {
            throw new BadRequestException({
              statusCode: HttpStatus.BAD_REQUEST,
              message: `Field "${fieldName}" có validation.min không được lớn hơn validation.max`,
            });
          }
        }

        // Validate pattern for string type
        if (
          fieldDef.validation.pattern !== undefined &&
          fieldDef.type !== 'string'
        ) {
          throw new BadRequestException({
            statusCode: HttpStatus.BAD_REQUEST,
            message: `Field "${fieldName}" chỉ có thể có pattern khi type là string`,
          });
        }
        if (
          fieldDef.validation.pattern !== undefined &&
          typeof fieldDef.validation.pattern !== 'string'
        ) {
          throw new BadRequestException({
            statusCode: HttpStatus.BAD_REQUEST,
            message: `Field "${fieldName}" có validation.pattern phải là string`,
          });
        }

        // Validate enum
        if (
          fieldDef.validation.enum !== undefined &&
          !Array.isArray(fieldDef.validation.enum)
        ) {
          throw new BadRequestException({
            statusCode: HttpStatus.BAD_REQUEST,
            message: `Field "${fieldName}" có validation.enum phải là array`,
          });
        }
      }
    }
  }
}
