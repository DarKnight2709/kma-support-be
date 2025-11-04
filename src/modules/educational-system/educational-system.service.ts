import {
  BadRequestException,
  ConflictException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { QueryFailedError, Repository } from 'typeorm';
import {
  CreateEducationalSystemDto,
  QueryEducationalSystemDeletedDto,
  QueryEducationalSystemDto,
  QueryEducationalSystemOptionsDto,
  UpdateEducationalSystemDto,
} from './educational-system.dto';

@Injectable()
export class EducationalSystemService {
  private readonly logger = new Logger(EducationalSystemService.name);

  constructor(
    @InjectRepository(EducationalSystemEntity)
    private readonly educationalSystemRepository: Repository<EducationalSystemEntity>,
  ) {}

  async create({ code, ...rest }: CreateEducationalSystemDto) {
    try {
      const educationalSystem = this.educationalSystemRepository.create({
        ...rest,
        code: code.split(',').map((item) => item.trim()),
      });

      const newEducationalSystem =
        await this.educationalSystemRepository.save(educationalSystem);

      return newEducationalSystem;
    } catch (error) {
      this.logger.error('Lỗi tạo hệ đào tạo', error);
      if (error instanceof QueryFailedError) {
        throw new ConflictException({
          statusCode: HttpStatus.CONFLICT,
          message: 'Hệ đào tạo đã tồn tại',
        });
      }
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Không thể tạo hệ đào tạo',
      });
    }
  }

  async findAll(queryDto: QueryEducationalSystemDto) {
    try {
      const {
        page = 1,
        limit = 10,
        search,
        educationLevels,
        tuitions,
        includeDeleted = false,
      } = queryDto;
      const skip = (page - 1) * limit;

      const queryBuilder = this.educationalSystemRepository
        .createQueryBuilder('educationalSystem')
        .orderBy('educationalSystem.createdAt', 'DESC')
        .skip(skip)
        .take(limit);

      if (includeDeleted) {
        queryBuilder.withDeleted();
      }

      // Filter by educationLevels if provided
      if (educationLevels) {
        queryBuilder.andWhere(
          'educationalSystem.educationLevels = :educationLevels',
          { educationLevels },
        );
      }

      // Filter by tuitions if provided
      if (tuitions) {
        queryBuilder.andWhere('educationalSystem.tuitions = :tuitions', {
          tuitions,
        });
      }

      // Search across multiple fields
      if (search) {
        queryBuilder.andWhere(
          '(educationalSystem.code LIKE :search OR ' +
            'educationalSystem.nameClass LIKE :search OR ' +
            'educationalSystem.studentCategory LIKE :search OR ' +
            'LOWER(educationalSystem.educationLevels) LIKE LOWER(:search) OR ' +
            'LOWER(educationalSystem.tuitions) LIKE LOWER(:search))',
          { search: `%${search}%` },
        );
      }

      const [data, total] = await queryBuilder.getManyAndCount();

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
      this.logger.error('Lỗi lấy danh sách hệ đào tạo', error);
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Không thể lấy danh sách hệ đào tạo',
      });
    }
  }

  async findOne(id: string, includeDeleted = false) {
    try {
      const educationalSystem = await this.educationalSystemRepository.findOne({
        where: {
          id,
        },
        withDeleted: includeDeleted,
      });

      if (!educationalSystem) {
        throw new NotFoundException({
          statusCode: HttpStatus.NOT_FOUND,
          message: 'Không tìm thấy hệ đào tạo',
        });
      }

      return educationalSystem;
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      this.logger.error('Lỗi lấy thông tin hệ đào tạo', error);
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Không thể lấy thông tin hệ đào tạo',
      });
    }
  }

  async update(
    id: string,
    { code, ...updateEducationalSystemDto }: UpdateEducationalSystemDto,
  ) {
    try {
      const educationalSystem = await this.findOne(id);

      Object.assign(educationalSystem, updateEducationalSystemDto);

      // Convert code string to array if provided
      if (code) {
        educationalSystem.code = code.split(',').map((item) => item.trim());
      }

      const updatedEducationalSystem =
        await this.educationalSystemRepository.save(educationalSystem);

      return updatedEducationalSystem;
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      this.logger.error('Lỗi cập nhật hệ đào tạo', error);
      if (error instanceof QueryFailedError) {
        throw new ConflictException({
          statusCode: HttpStatus.CONFLICT,
          message: 'Hệ đào tạo với cùng trình độ đào tạo và học phí đã tồn tại',
        });
      }
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Không thể cập nhật hệ đào tạo',
      });
    }
  }

  async softRemove(id: string) {
    try {
      const educationalSystem = await this.findOne(id);

      await this.educationalSystemRepository.softRemove(educationalSystem);

      return { id };
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      this.logger.error('Lỗi xóa mềm hệ đào tạo', error);
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Không thể xóa mềm hệ đào tạo',
      });
    }
  }

  async hardRemove(id: string) {
    try {
      const educationalSystem = await this.findOne(id, true);

      await this.educationalSystemRepository.remove(educationalSystem);

      return { id };
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      this.logger.error('Lỗi xóa vĩnh viễn hệ đào tạo', error);
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Không thể xóa vĩnh viễn hệ đào tạo',
      });
    }
  }

  async restore(id: string) {
    this.logger.debug(`Khôi phục hệ đào tạo ${id}`);
    try {
      const educationalSystem = await this.findOne(id, true);

      await this.educationalSystemRepository.restore(id);

      return educationalSystem;
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      this.logger.error('Lỗi khôi phục hệ đào tạo', error);
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Không thể khôi phục hệ đào tạo',
      });
    }
  }

  async getDeletedRecords(queryDto: QueryEducationalSystemDeletedDto) {
    try {
      const {
        page = 1,
        limit = 10,
        search,
        educationLevels,
        tuitions,
      } = queryDto;
      const skip = (page - 1) * limit;

      const queryBuilder = this.educationalSystemRepository
        .createQueryBuilder('educationalSystem')
        .where('educationalSystem.deletedAt IS NOT NULL')
        .orderBy('educationalSystem.deletedAt', 'DESC')
        .skip(skip)
        .take(limit)
        .withDeleted();

      // Filter by educationLevels if provided
      if (educationLevels) {
        queryBuilder.andWhere(
          'educationalSystem.educationLevels = :educationLevels',
          { educationLevels },
        );
      }

      // Filter by tuitions if provided
      if (tuitions) {
        queryBuilder.andWhere('educationalSystem.tuitions = :tuitions', {
          tuitions,
        });
      }

      // Search across multiple fields
      if (search) {
        queryBuilder.andWhere(
          '(educationalSystem.code LIKE :search OR ' +
            'educationalSystem.nameClass LIKE :search OR ' +
            'educationalSystem.studentCategory LIKE :search OR ' +
            'LOWER(educationalSystem.educationLevels) LIKE LOWER(:search) OR ' +
            'LOWER(educationalSystem.tuitions) LIKE LOWER(:search))',
          { search: `%${search}%` },
        );
      }

      const [data, total] = await queryBuilder.getManyAndCount();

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
      this.logger.error('Lỗi lấy danh sách hệ đào tạo đã xóa', error);
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Không thể lấy danh sách hệ đào tạo đã xóa',
      });
    }
  }

  async getOptions(queryDto: QueryEducationalSystemOptionsDto) {
    try {
      const { page = 1, limit = 10, search } = queryDto;
      const skip = (page - 1) * limit;

      // Build query for distinct combinations
      const queryBuilder = this.educationalSystemRepository
        .createQueryBuilder('educationalSystem')
        .select([
          'DISTINCT educationalSystem.educationLevels as educationLevels',
          'educationalSystem.tuitions as tuitions',
        ])
        .orderBy('educationalSystem.educationLevels', 'ASC')
        .addOrderBy('educationalSystem.tuitions', 'ASC');

      // Add search condition across multiple fields if search is provided
      if (search) {
        queryBuilder.where(
          '(educationalSystem.code LIKE :search OR ' +
            'educationalSystem.nameClass LIKE :search OR ' +
            'educationalSystem.studentCategory LIKE :search OR ' +
            'LOWER(educationalSystem.educationLevels) LIKE LOWER(:search) OR ' +
            'LOWER(educationalSystem.tuitions) LIKE LOWER(:search))',
          { search: `%${search}%` },
        );
      }

      // Get total count for pagination
      const countQuery = this.educationalSystemRepository
        .createQueryBuilder('educationalSystem')
        .select(
          'COUNT(DISTINCT CONCAT(educationalSystem.educationLevels, educationalSystem.tuitions))',
          'count',
        );

      if (search) {
        countQuery.where(
          '(educationalSystem.code LIKE :search OR ' +
            'educationalSystem.nameClass LIKE :search OR ' +
            'educationalSystem.studentCategory LIKE :search OR ' +
            'LOWER(educationalSystem.educationLevels) LIKE LOWER(:search) OR ' +
            'LOWER(educationalSystem.tuitions) LIKE LOWER(:search))',
          { search: `%${search}%` },
        );
      }

      const totalResult = await countQuery.getRawOne();
      const total = parseInt(totalResult.count);

      // Add pagination
      queryBuilder.skip(skip).take(limit);

      const data = await queryBuilder.getRawMany();

      return {
        data: data.map((item) => ({
          educationLevels: item.educationlevels,
          tuitions: item.tuitions,
        })),
        meta: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      };
    } catch (error) {
      this.logger.error('Lỗi lấy danh sách options hệ đào tạo', error);
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Không thể lấy danh sách options hệ đào tạo',
      });
    }
  }
}
