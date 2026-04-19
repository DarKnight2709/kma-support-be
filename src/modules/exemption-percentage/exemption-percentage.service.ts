import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ExemptionPercentageEntity } from 'src/database/entities/exemption-percentage.entity';
import { ILike, Repository } from 'typeorm';
import { ExemptionPercentageDto, QueryExemptionPercentageDto } from './exemption-percentage.dto';
import { paginate } from 'src/shared/utils/paginate';

@Injectable()
export class ExemptionPercentageService {
  constructor(
    @InjectRepository(ExemptionPercentageEntity)
    private readonly exemptionPercentageRepository: Repository<ExemptionPercentageEntity>,
  ) {}

  async create(createExemptionPercentageDto: ExemptionPercentageDto) {
    const exemptionPercentage = this.exemptionPercentageRepository.create(createExemptionPercentageDto);
    return await this.exemptionPercentageRepository.save(exemptionPercentage);
  }

  async findAll(queryDto: QueryExemptionPercentageDto) {
    const { search, percentage } = queryDto;

    return paginate(this.exemptionPercentageRepository, queryDto, {
      where: {
        percentage: percentage || undefined,
        reason: search ? ILike(`%${search}%`) : undefined,
      },
      order: {
        percentage: 'DESC',
      },
    });
  }

  async update(id: string, updateExemptionPercentageDto: ExemptionPercentageDto) {
    const exemptionPercentage = await this.exemptionPercentageRepository.preload({
      id,
      percentage: updateExemptionPercentageDto.percentage,
      reason: updateExemptionPercentageDto.reason || '',
    });

    if (!exemptionPercentage) {
      throw new NotFoundException('Không tìm thấy phần trăm miễn giảm');
    }

    return await this.exemptionPercentageRepository.save(exemptionPercentage);
  }

  async hardRemove(id: string) {
    const result = await this.exemptionPercentageRepository.delete(id);

    if (result.affected === 0) {
      throw new NotFoundException('Không tìm thấy phần trăm miễn giảm');
    }

    return { id };
  }
}
