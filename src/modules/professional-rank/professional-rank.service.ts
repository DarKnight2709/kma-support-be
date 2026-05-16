import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ProfessionalRankEntity } from 'src/database/entities/professional-rank.entity';
import { paginate } from 'src/shared/utils/paginate';
import { ILike, In, QueryFailedError, Repository } from 'typeorm';
import { ProfessionalRankDto, QueryProfessionalRankDto, UpdateProfessionalRankDto } from './professional-rank.dto';

@Injectable()
export class ProfessionalRankService {
  constructor(
    @InjectRepository(ProfessionalRankEntity)
    private readonly professionalRankRepository: Repository<ProfessionalRankEntity>,
  ) {}

  async create(createProfessionalRankDto: ProfessionalRankDto) {
    try {
      const professionalRank = this.professionalRankRepository.create({
        ...createProfessionalRankDto,
        description: createProfessionalRankDto.description ?? '',
      });
      return await this.professionalRankRepository.save(professionalRank);
    } catch (error) {
      this.handlePersistenceError(error);
    }
  }

  async findAll(query: QueryProfessionalRankDto) {
    const { search } = query;
    return paginate(this.professionalRankRepository, query, {
      where: search ? { name: ILike(`%${search}%`) } : undefined,
      select: { id: true, name: true, description: true },
      order: { name: 'ASC' },
    });
  }

  async update(body: UpdateProfessionalRankDto) {
    const ids = body.data.map((item) => item.id);
    this.validateUniqueValues(ids, 'Danh sách hạng không được trùng ID');
    this.validateUniqueValues(
      body.data.map((item) => item.name.toLowerCase()),
      'Tên hạng trong danh sách cập nhật không được trùng lặp',
    );

    const professionalRanks = await this.professionalRankRepository.find({
      where: { id: In(ids) },
      select: { id: true, name: true, description: true },
    });

    if (professionalRanks.length !== ids.length) {
      const foundIds = new Set(professionalRanks.map((professionalRank) => professionalRank.id));
      const missingIds = ids.filter((id) => !foundIds.has(id));
      throw new NotFoundException(`Một hoặc nhiều hạng chức danh nghề nghiệp không tồn tại: ${missingIds.join(', ')}`);
    }

    const professionalRankMap = new Map(
      professionalRanks.map((professionalRank) => [professionalRank.id, professionalRank]),
    );
    const updatedProfessionalRanks = body.data.map((item) =>
      this.professionalRankRepository.merge(professionalRankMap.get(item.id)!, {
        name: item.name,
        description: item.description ?? '',
      }),
    );

    try {
      await this.professionalRankRepository.manager.transaction(async (manager) => {
        await manager.save(ProfessionalRankEntity, updatedProfessionalRanks);
      });
    } catch (error) {
      this.handlePersistenceError(error);
    }

    return this.professionalRankRepository.find({
      where: { id: In(ids) },
      select: { id: true, name: true, description: true },
      order: { name: 'ASC' },
    });
  }

  async remove(ids: string[]) {
    this.validateUniqueValues(ids, 'Danh sách ID không được trùng lặp');

    const existingProfessionalRanks = await this.professionalRankRepository.find({
      where: { id: In(ids) },
      select: { id: true },
    });

    if (existingProfessionalRanks.length !== ids.length) {
      const existingIds = new Set(existingProfessionalRanks.map((professionalRank) => professionalRank.id));
      const missingIds = ids.filter((id) => !existingIds.has(id));
      throw new NotFoundException(`Một hoặc nhiều hạng chức danh nghề nghiệp không tồn tại: ${missingIds.join(', ')}`);
    }

    const result = await this.professionalRankRepository.delete({ id: In(ids) });
    if ((result.affected ?? 0) === 0) {
      throw new NotFoundException('Hạng chức danh nghề nghiệp không tồn tại');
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
        throw new ConflictException('Hạng chức danh nghề nghiệp đã tồn tại');
      }
      if (driverError?.code === '23503') {
        throw new ConflictException('Hạng chức danh nghề nghiệp đang được liên kết với dữ liệu khác');
      }
    }

    throw error;
  }
}
