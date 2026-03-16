import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { ProjectBatchEntity } from 'src/database/entities/project-batch.entity';
import merge from 'src/shared/utils/merge';
import { ILike, QueryFailedError, Repository } from 'typeorm';
import { ProjectBatchDto, ProjectBatchQueryDto } from './project-batch.dto';

@Injectable()
export class ProjectBatchService {
  private readonly logger = new Logger(ProjectBatchService.name);

  constructor(
    @InjectRepository(ProjectBatchEntity)
    private readonly projectBatchRepository: Repository<ProjectBatchEntity>,
    @InjectRepository(AcademicYearEntity)
    private readonly academicYearRepository: Repository<AcademicYearEntity>,
  ) {}

  async create(dto: ProjectBatchDto) {
    await this.validateAcademicYear(dto.academicYearId);

    try {
      const projectBatch = this.projectBatchRepository.create(dto);
      return await this.projectBatchRepository.save(projectBatch);
    } catch (error) {
      this.logger.error('Lỗi tạo đợt đồ án', error);
      if (error instanceof QueryFailedError) {
        throw new ConflictException('Đợt đồ án đã tồn tại trong năm học');
      }
      throw new BadRequestException('Không thể tạo đợt đồ án');
    }
  }

  async findAll(queryDto: ProjectBatchQueryDto) {
    try {
      const { page, limit, search, academicYearId } = queryDto;
      const skip = (page - 1) * limit;

      const [data, total] = await this.projectBatchRepository.findAndCount({
        where: {
          name: search ? ILike(`%${search}%`) : undefined,
          academicYearId: academicYearId || undefined,
        },
        relations: {
          academicYear: true,
        },
        select: {
          id: true,
          name: true,
          status: true,
          academicYearId: true,
          academicYear: {
            id: true,
            yearCode: true,
          },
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
      this.logger.error('Lỗi lấy danh sách đợt đồ án', error);
      throw new BadRequestException('Không thể lấy danh sách đợt đồ án');
    }
  }

  async update(id: string, dto: ProjectBatchDto) {
    const projectBatch = await this.projectBatchRepository.findOne({ where: { id } });
    if (!projectBatch) {
      throw new NotFoundException('Không tìm thấy đợt đồ án');
    }

    await this.validateAcademicYear(dto.academicYearId);

    const updatedProjectBatch = merge(projectBatch, dto, ['name', 'academicYearId', 'status']);

    try {
      return await this.projectBatchRepository.save(updatedProjectBatch);
    } catch (error) {
      this.logger.error('Lỗi cập nhật đợt đồ án', error);
      if (error instanceof QueryFailedError) {
        throw new ConflictException('Đợt đồ án đã tồn tại trong năm học');
      }
      throw new BadRequestException('Không thể cập nhật đợt đồ án');
    }
  }

  async hardRemove(id: string) {
    const projectBatch = await this.projectBatchRepository.findOne({ where: { id } });
    if (!projectBatch) {
      throw new NotFoundException('Không tìm thấy đợt đồ án');
    }

    try {
      await this.projectBatchRepository.remove(projectBatch);
      return { id };
    } catch (error) {
      this.logger.error('Lỗi xóa đợt đồ án', error);
      throw new BadRequestException('Không thể xóa đợt đồ án này, có thể đang được sử dụng');
    }
  }

  async findById(id: string) {
    return await this.projectBatchRepository.findOne({
      where: { id },
      relations: {
        academicYear: true,
      },
    });
  }

  private async validateAcademicYear(academicYearId: string) {
    const academicYear = await this.academicYearRepository.findOne({
      where: { id: academicYearId },
      select: { id: true },
    });
    if (!academicYear) {
      throw new NotFoundException('Năm học không tồn tại');
    }
  }
}
