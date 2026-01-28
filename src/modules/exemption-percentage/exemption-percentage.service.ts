import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ExemptionPercentageEntity } from 'src/database/entities/exemption-percentage.entity';
import { ILike, QueryFailedError, Repository } from 'typeorm';
import {
  CreateExemptionPercentageDto,
  QueryExemptionPercentageDto,
  UpdateExemptionPercentageDto,
} from './exemption-percentage.dto';
import merge from '../../shared/utils/merge';

@Injectable()
export class ExemptionPercentageService {
  private readonly logger = new Logger(ExemptionPercentageService.name);

  constructor(
    @InjectRepository(ExemptionPercentageEntity)
    private readonly exemptionPercentageRepository: Repository<ExemptionPercentageEntity>,
  ) {}

  async create(createExemptionPercentageDto: CreateExemptionPercentageDto) {
    try {
      const exemptionPercentage = this.exemptionPercentageRepository.create(createExemptionPercentageDto);

      return await this.exemptionPercentageRepository.save(exemptionPercentage);
    } catch (error) {
      this.logger.error('Lỗi tạo phần trăm miễn giảm', error);
      if (error instanceof QueryFailedError) {
        throw new ConflictException({
          message: 'Phần trăm miễn giảm đã tồn tại',
        });
      }
      throw new BadRequestException({
        message: 'Không thể tạo phần trăm miễn giảm',
      });
    }
  }

  async findAll(queryDto: QueryExemptionPercentageDto) {
    try {
      const { page, limit, search, percentage } = queryDto;
      const skip = (page - 1) * limit;

      const whereCondition: any = {
        percentage: percentage || undefined,
      };

      if (search) {
        whereCondition.reason = ILike(`%${search}%`);
      }

      Object.keys(whereCondition).forEach((key) => {
        if (whereCondition[key] === undefined) {
          delete whereCondition[key];
        }
      });

      const [data, total] = await this.exemptionPercentageRepository.findAndCount({
        where: whereCondition,
        skip,
        take: limit,
        order: {
          percentage: 'DESC',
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
      this.logger.error('Lỗi lấy danh sách phần trăm miễn giảm', error);
      throw new BadRequestException({
        message: 'Không thể lấy danh sách phần trăm miễn giảm',
      });
    }
  }

  async update(id: string, updateExemptionPercentageDto: UpdateExemptionPercentageDto) {
    const exemptionPercentage = await this.exemptionPercentageRepository.findOne({
      where: {
        id,
      },
    });

    if (!exemptionPercentage) {
      throw new NotFoundException({
        message: 'Không tìm thấy phần trăm miễn giảm',
      });
    }
    try {
      const updatedExemptionPercentage = merge(exemptionPercentage, updateExemptionPercentageDto, [
        'percentage',
        'reason',
      ]);

      return await this.exemptionPercentageRepository.save(updatedExemptionPercentage);
    } catch (error) {
      this.logger.error('Lỗi cập nhật phần trăm miễn giảm', error);
      if (error instanceof QueryFailedError) {
        throw new ConflictException({
          message: 'Phần trăm miễn giảm đã tồn tại',
        });
      }
      throw new BadRequestException({
        message: 'Không thể cập nhật phần trăm miễn giảm',
      });
    }
  }

  async hardRemove(id: string) {
    const exemptionPercentage = await this.exemptionPercentageRepository.findOne({
      where: {
        id,
      },
    });

    if (!exemptionPercentage) {
      throw new NotFoundException({
        message: 'Không tìm thấy phần trăm miễn giảm',
      });
    }
    try {
      await this.exemptionPercentageRepository.remove(exemptionPercentage);

      return { id };
    } catch (error) {
      this.logger.error('Lỗi xóa vĩnh viễn phần trăm miễn giảm', error);
      throw new BadRequestException({
        message: 'Không thể xóa vĩnh viễn phần trăm miễn giảm',
      });
    }
  }
}
