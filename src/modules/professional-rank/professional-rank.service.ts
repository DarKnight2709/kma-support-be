import {
  BadRequestException,
  ConflictException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ProfessionalRankEntity } from 'src/database/entities/professional-rank.entity';
import { ILike, QueryFailedError, Repository } from 'typeorm';
import {
  CreateProfessionalRankDto,
  QueryProfessionalRankDto,
  UpdateProfessionalRankDto,
} from './professional-rank.dto';

@Injectable()
export class ProfessionalRankService {
  constructor(
    @InjectRepository(ProfessionalRankEntity)
    private readonly professionalRankRepository: Repository<ProfessionalRankEntity>,
  ) {}

  async create(createProfessionalRankDto: CreateProfessionalRankDto) {
    try {
      const professionalRank = this.professionalRankRepository.create(
        createProfessionalRankDto,
      );

      const newProfessionalRank =
        await this.professionalRankRepository.save(professionalRank);

      return newProfessionalRank;
    } catch (error) {
      if (error instanceof QueryFailedError) {
        throw new ConflictException({
          statusCode: HttpStatus.CONFLICT,
          message: 'Hạng chứ danh nghề nghiệp đã tồn tại',
        });
      }
      Logger.error('Lỗi tạo hạng chứ danh nghề nghiệp', error);
      throw new BadRequestException('Lỗi tạo hạng chứ danh nghề nghiệp');
    }
  }

  async findAll(query: QueryProfessionalRankDto) {
    try {
      const { search } = query;
      const professionalRanks = await this.professionalRankRepository.find({
        where: {
          name: search ? ILike(`%${search}%`) : undefined,
        },
      });
      return professionalRanks;
    } catch (error) {
      Logger.error('Lỗi lấy danh sách hạng chứ danh nghề nghiệp', error);
      throw new BadRequestException(
        'Lỗi lấy danh sách hạng chứ danh nghề nghiệp',
      );
    }
  }

  async update(
    id: string,
    updateProfessionalRankDto: UpdateProfessionalRankDto,
  ) {
    try {
      const professionalRank = await this.professionalRankRepository.findOne({
        where: { id },
      });
      if (!professionalRank) {
        throw new NotFoundException('Hạng chứ danh nghề nghiệp không tồn tại');
      }
      Object.assign(professionalRank, updateProfessionalRankDto);
      const updatedProfessionalRank =
        await this.professionalRankRepository.save(professionalRank);
      return updatedProfessionalRank;
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      Logger.error('Lỗi cập nhật hạng chứ danh nghề nghiệp', error);
      if (error instanceof QueryFailedError) {
        throw new ConflictException({
          statusCode: HttpStatus.CONFLICT,
          message: 'Hạng chứ danh nghề nghiệp đã tồn tại',
        });
      }
      throw new BadRequestException('Lỗi cập nhật hạng chứ danh nghề nghiệp');
    }
  }

  async remove(id: string) {
    try {
      const professionalRank = await this.professionalRankRepository.findOne({
        where: { id },
      });
      if (!professionalRank) {
        throw new NotFoundException('Hạng chứ danh nghề nghiệp không tồn tại');
      }
      await this.professionalRankRepository.remove(professionalRank);
      return {
        statusCode: HttpStatus.OK,
        message: 'Xóa hạng chứ danh nghề nghiệp thành công',
      };
    } catch (error) {
      Logger.error('Lỗi xóa hạng chứ danh nghề nghiệp', error);
      throw new BadRequestException('Lỗi xóa hạng chứ danh nghề nghiệp');
    }
  }
}
