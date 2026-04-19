import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { ProjectBatchEntity } from 'src/database/entities/project-batch.entity';
import { ILike, Repository } from 'typeorm';
import { ProjectBatchDto, ProjectBatchQueryDto } from './project-batch.dto';
import { paginate } from 'src/shared/utils/paginate';

@Injectable()
export class ProjectBatchService {
  constructor(
    @InjectRepository(ProjectBatchEntity)
    private readonly projectBatchRepository: Repository<ProjectBatchEntity>,
    @InjectRepository(AcademicYearEntity)
    private readonly academicYearRepository: Repository<AcademicYearEntity>,
  ) {}

  async create(dto: ProjectBatchDto) {
    await this.validateAcademicYear(dto.academicYearId);
    const projectBatch = this.projectBatchRepository.create(dto);
    return await this.projectBatchRepository.save(projectBatch);
  }

  async findAll(queryDto: ProjectBatchQueryDto) {
    const { search, academicYearId } = queryDto;

    return paginate(this.projectBatchRepository, queryDto, {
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
      order: {
        name: 'ASC',
      },
    });
  }

  async update(id: string, dto: ProjectBatchDto) {
    await this.validateAcademicYear(dto.academicYearId);

    const projectBatch = await this.projectBatchRepository.preload({
      id,
      name: dto.name,
      academicYearId: dto.academicYearId,
      status: dto.status,
    });

    if (!projectBatch) {
      throw new NotFoundException('Không tìm thấy đợt đồ án');
    }

    return await this.projectBatchRepository.save(projectBatch);
  }

  async hardRemove(id: string) {
    const result = await this.projectBatchRepository.delete(id);
    if (result.affected === 0) {
      throw new NotFoundException('Không tìm thấy đợt đồ án');
    }
    return { id };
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
