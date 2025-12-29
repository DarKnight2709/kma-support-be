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
import { ScientificResearchEntity } from 'src/database/entities/scientific-research.entity';
import { validateDynamicFieldsSchema } from 'src/shared/utils/dynamic-fields.validator';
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

      // Validate duplicate names in input
      this.validateDuplicateNames(items.map((item) => item.name.trim()));

      // Check existing names in database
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

      // Validate and load parents
      const parents = await this.validateAndLoadParents(
        items,
        queryRunner.manager,
      );

      // Create entities
      const createdItems: ScientificResearchTypesEntity[] = [];

      for (const item of items) {
        const level = item.parentId ? 1 : 0;

        // Validate dynamicFieldsSchema only for level 0
        if (item.dynamicFieldsSchema) {
          if (level !== 0) {
            throw new BadRequestException({
              statusCode: HttpStatus.BAD_REQUEST,
              message:
                'Chỉ các loại nghiên cứu khoa học level 0 mới có thể có dynamic fields schema',
            });
          }
          validateDynamicFieldsSchema(item.dynamicFieldsSchema);
        }

        const entity = queryRunner.manager.create(
          ScientificResearchTypesEntity,
          {
            name: item.name.trim(),
            withFacultyDepartment:
              level === 0 ? item.withFacultyDepartment : false,
            divideEqually: level === 0 ? item.divideEqually : false,
            standardHours: level !== 0 ? item.standardHours : 0,
            level,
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
        message: 'Tạo loại nghiên cứu khoa học thành công',
      };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      this.logger.error('Lỗi tạo loại nghiên cứu khoa học', error);
      return this.handleError(error);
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
        data: trees.sort(
          (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
        ),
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
          relations: { children: true },
        },
      );

      if (!item) {
        throw new NotFoundException({
          statusCode: HttpStatus.NOT_FOUND,
          message: 'Không tìm thấy loại nghiên cứu khoa học',
        });
      }

      // Validate duplicate name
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

      // Handle parentId update
      await this.handleParentUpdate(item, updateDto.parentId, queryRunner);

      // Validate and update dynamicFieldsSchema (only for level 0)
      if (updateDto.dynamicFieldsSchema !== undefined) {
        if (item.level !== 0) {
          throw new BadRequestException({
            statusCode: HttpStatus.BAD_REQUEST,
            message:
              'Chỉ các loại nghiên cứu khoa học level 0 mới có thể có dynamic fields schema',
          });
        }
        validateDynamicFieldsSchema(updateDto.dynamicFieldsSchema);
        item.dynamicFieldsSchema = updateDto.dynamicFieldsSchema;
      }

      // Update fields
      if (updateDto.name !== undefined) {
        item.name = updateDto.name.trim();
      }
      if (updateDto.withFacultyDepartment !== undefined && item.level === 0) {
        item.withFacultyDepartment = updateDto.withFacultyDepartment;
      }
      if (updateDto.divideEqually !== undefined && item.level === 0) {
        item.divideEqually = updateDto.divideEqually;
      }
      if (updateDto.standardHours !== undefined && item.level !== 0) {
        item.standardHours = updateDto.standardHours;
      }

      await queryRunner.manager.save(ScientificResearchTypesEntity, item);
      await queryRunner.commitTransaction();

      return {
        message: 'Cập nhật loại nghiên cứu khoa học thành công',
      };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      this.logger.error('Lỗi cập nhật loại nghiên cứu khoa học', error);
      return this.handleError(error);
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
        },
      );

      if (!item) {
        throw new NotFoundException({
          statusCode: HttpStatus.NOT_FOUND,
          message: 'Không tìm thấy loại nghiên cứu khoa học',
        });
      }

      // Check if any scientific research uses this type
      const scientificResearch = await queryRunner.manager.findOne(
        ScientificResearchEntity,
        {
          where: [{ typeId: id }, { type: { parentId: id } }],
          relations: { type: true },
        },
      );

      if (scientificResearch) {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message:
            'Không thể xóa loại nghiên cứu khoa học đang có nghiên cứu thuộc vào loại nghiên cứu này',
        });
      }

      await queryRunner.manager.remove(ScientificResearchTypesEntity, item);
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
   * Validate duplicate names in input
   */
  private validateDuplicateNames(names: string[]): void {
    const duplicates = names.filter(
      (name, index) => names.indexOf(name) !== index,
    );
    if (duplicates.length > 0) {
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: `Tên loại nghiên cứu bị trùng lặp: ${duplicates.join(', ')}`,
      });
    }
  }

  /**
   * Validate and load parent entities
   */
  private async validateAndLoadParents(
    items: Array<{ parentId?: string }>,
    manager: any,
  ): Promise<ScientificResearchTypesEntity[]> {
    const parentIds = [
      ...new Set<string>(
        items
          .map((item) => item.parentId ?? '')
          .filter((id) => id !== undefined && id !== null && id !== ''),
      ),
    ];

    if (parentIds.length === 0) {
      return [];
    }

    const parents = await manager.findBy(
      ScientificResearchTypesEntity,
      parentIds.map((id) => ({ id })),
    );

    if (parents.length !== parentIds.length) {
      const foundIds = parents.map((p) => p.id);
      const notFoundIds = parentIds.filter((id) => !foundIds.includes(id));
      throw new NotFoundException({
        statusCode: HttpStatus.NOT_FOUND,
        message: `Không tìm thấy loại cha với ID: ${notFoundIds.join(', ')}`,
      });
    }

    // Validate all parents must be level 0
    const invalidParents = parents.filter((p) => p.level !== 0);
    if (invalidParents.length > 0) {
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: `Loại cha phải là level 0. ID không hợp lệ: ${invalidParents.map((p) => p.id).join(', ')}`,
      });
    }

    return parents;
  }

  /**
   * Handle parent update logic
   */
  private async handleParentUpdate(
    item: ScientificResearchTypesEntity,
    parentId: string | undefined,
    queryRunner: any,
  ): Promise<void> {
    if (parentId) {
      if (parentId !== item.parentId) {
        if (item.children && item.children.length > 0) {
          throw new BadRequestException({
            statusCode: HttpStatus.BAD_REQUEST,
            message:
              'Không thể cập nhật loại cha có loại con đang tồn tại vào 1 loại cha khác',
          });
        }

        const parent = await queryRunner.manager.findOne(
          ScientificResearchTypesEntity,
          {
            where: { id: parentId },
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
        item.level = 1;
        item.parentId = parent.id;
        item.dynamicFieldsSchema = null;
        item.withFacultyDepartment = false;
        item.divideEqually = false;
      }
    } else {
      item.parent = null;
      item.level = 0;
      item.parentId = null;
    }
  }

  /**
   * Handle errors consistently
   */
  private handleError(error: any): never {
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
      message: 'Không thể thực hiện thao tác',
    });
  }
}
