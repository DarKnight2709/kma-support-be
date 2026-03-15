import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ProfessionalRankEntity } from 'src/database/entities/professional-rank.entity';
import { ILike, QueryFailedError, Repository } from 'typeorm';
import {
  CreateProfessionalRankDto,
  QueryProfessionalRankDto,
  UpdateProfessionalRankDto,
} from './professional-rank.dto';
import merge from '../../shared/utils/merge';

@Injectable()
export class ProfessionalRankService {
  constructor(
    @InjectRepository(ProfessionalRankEntity)
    private readonly professionalRankRepository: Repository<ProfessionalRankEntity>,
  ) {}

  async create(createProfessionalRankDto: CreateProfessionalRankDto) {
    try {
      const professionalRank = this.professionalRankRepository.create(createProfessionalRankDto);

      return await this.professionalRankRepository.save(professionalRank);
    } catch (error) {
      if (error instanceof QueryFailedError) {
        throw new ConflictException({
          message: 'Hạng chức danh nghề nghiệp đã tồn tại',
        });
      }
      Logger.error('Lỗi tạo hạng chức danh nghề nghiệp', error);
      throw new BadRequestException('Lỗi tạo hạng chức danh nghề nghiệp');
    }
  }

  async findAll(query: QueryProfessionalRankDto) {
    try {
      const { search, page, limit } = query;
      const skip = (page - 1) * limit;

      const [data, total] = await this.professionalRankRepository.findAndCount({
        where: {
          name: search ? ILike(`%${search}%`) : undefined,
        },
        skip,
        take: limit,
        order: {
          name: 'ASC',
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
      Logger.error('Lỗi lấy danh sách hạng chức danh nghề nghiệp', error);
      throw new BadRequestException('Lỗi lấy danh sách hạng chức danh nghề nghiệp');
    }
  }

  async update(id: string, updateProfessionalRankDto: UpdateProfessionalRankDto) {
    const professionalRank = await this.professionalRankRepository.findOne({
      where: { id },
    });
    if (!professionalRank) {
      throw new NotFoundException('Hạng chức danh nghề nghiệp không tồn tại');
    }
    try {
      const updatedProfessionalRank = merge(professionalRank, updateProfessionalRankDto, ['name', 'description'], {
        defaults: { description: '' },
      });

      return await this.professionalRankRepository.save(updatedProfessionalRank);
    } catch (error) {
      Logger.error('Lỗi cập nhật hạng chức danh nghề nghiệp', error);
      if (error instanceof QueryFailedError) {
        throw new ConflictException({
          message: 'Hạng chức danh nghề nghiệp đã tồn tại',
        });
      }
      throw new BadRequestException('Lỗi cập nhật hạng chức danh nghề nghiệp');
    }
  }

  async remove(id: string) {
    const professionalRank = await this.professionalRankRepository.findOne({
      where: { id },
    });
    if (!professionalRank) {
      throw new NotFoundException('Hạng chức danh nghề nghiệp không tồn tại');
    }
    try {
      await this.professionalRankRepository.remove(professionalRank);
      return {
        message: 'Xóa hạng chức danh nghề nghiệp thành công',
      };
    } catch (error) {
      Logger.error('Lỗi xóa hạng chức danh nghề nghiệp', error);
      throw new BadRequestException('Lỗi xóa hạng chức danh nghề nghiệp');
    }
  }
}
