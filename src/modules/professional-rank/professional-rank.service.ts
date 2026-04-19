import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ProfessionalRankEntity } from 'src/database/entities/professional-rank.entity';
import { ILike, Repository } from 'typeorm';
import { ProfessionalRankDto, QueryProfessionalRankDto } from './professional-rank.dto';
import { paginate } from 'src/shared/utils/paginate';

@Injectable()
export class ProfessionalRankService {
  constructor(
    @InjectRepository(ProfessionalRankEntity)
    private readonly professionalRankRepository: Repository<ProfessionalRankEntity>,
  ) {}

  async create(createProfessionalRankDto: ProfessionalRankDto) {
    const professionalRank = this.professionalRankRepository.create(createProfessionalRankDto);
    return await this.professionalRankRepository.save(professionalRank);
  }

  async findAll(query: QueryProfessionalRankDto) {
    const { search } = query;

    return paginate(this.professionalRankRepository, query, {
      where: {
        name: search ? ILike(`%${search}%`) : undefined,
      },
      order: {
        name: 'ASC',
      },
    });
  }

  async update(id: string, updateProfessionalRankDto: ProfessionalRankDto) {
    const professionalRank = await this.professionalRankRepository.preload({
      id,
      name: updateProfessionalRankDto.name,
      description: updateProfessionalRankDto.description || '',
    });
    if (!professionalRank) {
      throw new NotFoundException('Hạng chức danh nghề nghiệp không tồn tại');
    }
    return await this.professionalRankRepository.save(professionalRank);
  }

  async remove(id: string) {
    const result = await this.professionalRankRepository.delete(id);
    if (result.affected === 0) {
      throw new NotFoundException('Hạng chức danh nghề nghiệp không tồn tại');
    }
    return { id };
  }
}
