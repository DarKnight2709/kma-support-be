import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ExemptionPercentageEntity } from 'src/database/entities/exemption-percentage.entity';
import { paginate } from 'src/shared/utils/paginate';
import { ILike, In, QueryFailedError, Repository } from 'typeorm';
import {
  ExemptionPercentageDto,
  QueryExemptionPercentageDto,
  UpdateExemptionPercentageDto,
} from './exemption-percentage.dto';

@Injectable()
export class ExemptionPercentageService {
  constructor(
    @InjectRepository(ExemptionPercentageEntity)
    private readonly exemptionPercentageRepository: Repository<ExemptionPercentageEntity>,
  ) {}

  async create(createExemptionPercentageDto: ExemptionPercentageDto) {
    try {
      const exemptionPercentage = this.exemptionPercentageRepository.create(createExemptionPercentageDto);
      return await this.exemptionPercentageRepository.save(exemptionPercentage);
    } catch (error) {
      this.handlePersistenceError(error);
    }
  }

  async findAll(queryDto: QueryExemptionPercentageDto) {
    const { search, percentage } = queryDto;
    return paginate(this.exemptionPercentageRepository, queryDto, {
      where: {
        percentage: percentage ?? undefined,
        reason: search ? ILike(`%${search}%`) : undefined,
      },
      select: { id: true, percentage: true, reason: true },
      order: { percentage: 'DESC', reason: 'ASC' },
    });
  }

  async update(body: UpdateExemptionPercentageDto) {
    const ids = body.data.map((item) => item.id);
    this.validateUniqueValues(ids, 'Danh sách phần trăm miễn giảm không được trùng ID');

    const exemptionPercentages = await this.exemptionPercentageRepository.find({
      where: { id: In(ids) },
      select: { id: true, percentage: true, reason: true },
    });

    if (exemptionPercentages.length !== ids.length) {
      const foundIds = new Set(exemptionPercentages.map((exemptionPercentage) => exemptionPercentage.id));
      const missingIds = ids.filter((id) => !foundIds.has(id));
      throw new NotFoundException(`Một hoặc nhiều phần trăm miễn giảm không tồn tại: ${missingIds.join(', ')}`);
    }

    const exemptionPercentageMap = new Map(
      exemptionPercentages.map((exemptionPercentage) => [exemptionPercentage.id, exemptionPercentage]),
    );
    const updatedExemptionPercentages = body.data.map((item) =>
      this.exemptionPercentageRepository.merge(exemptionPercentageMap.get(item.id)!, {
        percentage: item.percentage,
        reason: item.reason,
      }),
    );

    try {
      await this.exemptionPercentageRepository.manager.transaction(async (manager) => {
        await manager.save(ExemptionPercentageEntity, updatedExemptionPercentages);
      });
    } catch (error) {
      this.handlePersistenceError(error);
    }

    return this.exemptionPercentageRepository.find({
      where: { id: In(ids) },
      select: { id: true, percentage: true, reason: true },
      order: { percentage: 'DESC', reason: 'ASC' },
    });
  }

  async remove(ids: string[]) {
    this.validateUniqueValues(ids, 'Danh sách ID không được trùng lặp');

    const existingExemptionPercentages = await this.exemptionPercentageRepository.find({
      where: { id: In(ids) },
      select: { id: true },
    });

    if (existingExemptionPercentages.length !== ids.length) {
      const existingIds = new Set(existingExemptionPercentages.map((exemptionPercentage) => exemptionPercentage.id));
      const missingIds = ids.filter((id) => !existingIds.has(id));
      throw new NotFoundException(`Một hoặc nhiều phần trăm miễn giảm không tồn tại: ${missingIds.join(', ')}`);
    }

    const result = await this.exemptionPercentageRepository.delete({ id: In(ids) });
    if ((result.affected ?? 0) === 0) {
      throw new NotFoundException('Không tìm thấy phần trăm miễn giảm');
    }

    return ids;
  }

  private validateUniqueValues(values: string[], message: string) {
    if (new Set(values).size !== values.length) {
      throw new BadRequestException(message);
    }
  }

  private handlePersistenceError(error: unknown): never {
    if (error instanceof QueryFailedError) {
      const driverError = error.driverError as { code?: string };
      if (driverError?.code === '23505') {
        throw new ConflictException('Phần trăm miễn giảm đã tồn tại');
      }
      if (driverError?.code === '23503') {
        throw new ConflictException('Phần trăm miễn giảm đang được liên kết với dữ liệu khác');
      }
    }

    throw error;
  }
}
