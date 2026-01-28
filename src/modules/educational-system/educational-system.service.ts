import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { EducationLevels } from 'src/shared/enums/education-levels.enum';
import { QueryFailedError, Repository } from 'typeorm';
import {
  CreateEducationalSystemDto,
  QueryEducationalSystemDto,
  UpdateEducationalSystemDto,
} from './educational-system.dto';
import merge from '../../shared/utils/merge';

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

      return await this.educationalSystemRepository.save(educationalSystem);
    } catch (error) {
      this.logger.error('Lỗi tạo hệ đào tạo', error);
      if (error instanceof QueryFailedError) {
        throw new ConflictException({
          message: 'Hệ đào tạo đã tồn tại',
        });
      }
      throw new BadRequestException({
        message: 'Không thể tạo hệ đào tạo',
      });
    }
  }

  async findAll(queryDto: QueryEducationalSystemDto) {
    try {
      const { page, limit, educationLevels, tuitions, isProject, search } = queryDto;
      const skip = (page - 1) * limit;

      const qb = this.educationalSystemRepository
        .createQueryBuilder('es')
        .skip(skip)
        .take(limit)
        .orderBy('es.educationLevels', 'ASC')
        .addOrderBy('es.tuitions', 'ASC');

      if (educationLevels) {
        qb.andWhere('es.educationLevels = :educationLevels', {
          educationLevels,
        });
      }

      if (tuitions) {
        qb.andWhere('es.tuitions = :tuitions', {
          tuitions,
        });
      }

      if (isProject !== undefined) {
        if (isProject) {
          qb.andWhere('es.educationLevels = :projectLevel', {
            projectLevel: EducationLevels.Project,
          });
        } else {
          qb.andWhere('es.educationLevels != :projectLevel', {
            projectLevel: EducationLevels.Project,
          });
        }
      }

      if (search) {
        qb.andWhere(
          `(CAST(es.educationLevels AS TEXT) ILIKE :search OR CAST(es.tuitions AS TEXT) ILIKE :search) or es.studentCategory ILIKE :search`,
          {
            search: `%${search}%`,
          },
        );
      }

      const [data, total] = await qb.getManyAndCount();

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
        message: 'Không thể lấy danh sách hệ đào tạo',
      });
    }
  }

  async update(id: string, { code, ...updateEducationalSystemDto }: UpdateEducationalSystemDto) {
    const educationalSystem = await this.educationalSystemRepository.findOne({
      where: {
        id,
      },
    });

    if (!educationalSystem) {
      throw new NotFoundException({
        message: 'Không tìm thấy hệ đào tạo',
      });
    }
    try {
      const updatedEducationalSystem = merge(
        educationalSystem,
        updateEducationalSystemDto,
        ['educationLevels', 'tuitions', 'studentCategory', 'countLecturer', 'coefficient', 'nameClass'],
        {
          defaults: {
            studentCategory: '',
            countLecturer: 1,
            coefficient: 1,
            nameClass: '',
          },
        },
      );

      if (code) {
        updatedEducationalSystem.code = code.split(',').map((item) => item.trim());
      }

      return await this.educationalSystemRepository.save(updatedEducationalSystem);
    } catch (error) {
      this.logger.error('Lỗi cập nhật hệ đào tạo', error);
      if (error instanceof QueryFailedError) {
        throw new ConflictException({
          message: 'Hệ đào tạo với cùng trình độ đào tạo và học phí đã tồn tại',
        });
      }
      throw new BadRequestException({
        message: 'Không thể cập nhật hệ đào tạo',
      });
    }
  }

  async hardRemove(id: string) {
    const educationalSystem = await this.educationalSystemRepository.findOne({
      where: {
        id,
      },
    });

    if (!educationalSystem) {
      throw new NotFoundException({
        message: 'Không tìm thấy hệ đào tạo',
      });
    }
    try {
      await this.educationalSystemRepository.remove(educationalSystem);

      return { id };
    } catch (error) {
      this.logger.error('Lỗi xóa vĩnh viễn hệ đào tạo', error);
      throw new BadRequestException({
        message: 'Không thể xóa vĩnh viễn hệ đào tạo',
      });
    }
  }
}
