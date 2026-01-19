import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { ILike, QueryFailedError, Repository } from 'typeorm';
import {
  CreateAcademicYearDto,
  QueryAcademicYearDto,
  UpdateAcademicYearDto,
} from './academic-years.dto';
import merge from '../../shared/utils/merge';

@Injectable()
export class AcademicYearsService {
  private readonly logger = new Logger(AcademicYearsService.name);

  constructor(
    @InjectRepository(AcademicYearEntity)
    private readonly academicYearRepository: Repository<AcademicYearEntity>,
  ) {}

  async create(createAcademicYearDto: CreateAcademicYearDto) {
    try {
      const academicYear = this.academicYearRepository.create(
        createAcademicYearDto,
      );

      return await this.academicYearRepository.save(academicYear);
    } catch (error) {
      this.logger.error('Lỗi tạo năm học', error);
      if (error instanceof QueryFailedError) {
        throw new ConflictException('Năm học đã tồn tại');
      }
      throw new BadRequestException('Không thể tạo năm học');
    }
  }

  async findAll(queryDto: QueryAcademicYearDto) {
    try {
      const { page, limit, search } = queryDto;
      const skip = (page - 1) * limit;

      const [data, total] = await this.academicYearRepository.findAndCount({
        where: {
          yearCode: search ? ILike(`%${search}%`) : undefined,
        },
        skip,
        take: limit,
        order: {
          createdAt: 'DESC',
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
      this.logger.error('Lỗi lấy danh sách năm học', error);
      throw new BadRequestException('Không thể lấy danh sách năm học');
    }
  }

  async update(id: string, updateAcademicYearDto: UpdateAcademicYearDto) {
    const academicYear = await this.academicYearRepository.findOne({
      where: {
        id,
      },
    });

    if (!academicYear) {
      throw new NotFoundException('Không tìm thấy năm học');
    }

    try {
      const updatedAcademicYear = merge(academicYear, updateAcademicYearDto, [
        'yearCode',
      ]);
      return await this.academicYearRepository.save(updatedAcademicYear);
    } catch (error) {
      this.logger.error('Lỗi cập nhật năm học', error);
      if (error instanceof QueryFailedError) {
        throw new ConflictException('Mã năm học đã tồn tại');
      }
      throw new BadRequestException('Không thể cập nhật năm học');
    }
  }

  async hardRemove(id: string) {
    const academicYear = await this.academicYearRepository.findOne({
      where: {
        id,
      },
    });

    if (!academicYear) {
      throw new NotFoundException('Không tìm thấy năm học');
    }

    try {
      await this.academicYearRepository.remove(academicYear);
      return { id };
    } catch (error) {
      this.logger.error('Lỗi xóa vĩnh viễn năm học', error);
      throw new BadRequestException(
        'Không thể xóa năm học này, có thể đang được sử dụng',
      );
    }
  }
}
