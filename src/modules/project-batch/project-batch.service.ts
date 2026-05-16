import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { ProjectBatchEntity } from 'src/database/entities/project-batch.entity';
import { paginate } from 'src/shared/utils/paginate';
import { ILike, In, QueryFailedError, Repository } from 'typeorm';
import { ProjectBatchDto, ProjectBatchQueryDto, UpdateProjectBatchDto } from './project-batch.dto';

@Injectable()
export class ProjectBatchService {
  constructor(
    @InjectRepository(ProjectBatchEntity)
    private readonly projectBatchRepository: Repository<ProjectBatchEntity>,
    @InjectRepository(AcademicYearEntity)
    private readonly academicYearRepository: Repository<AcademicYearEntity>,
  ) {}

  async create(dto: ProjectBatchDto) {
    await this.validateAcademicYears([dto.academicYearId]);

    try {
      const projectBatch = this.projectBatchRepository.create(dto);
      const savedProjectBatch = await this.projectBatchRepository.save(projectBatch);
      return this.findOneOrFail(savedProjectBatch.id);
    } catch (error) {
      this.handlePersistenceError(error);
    }
  }

  async findAll(queryDto: ProjectBatchQueryDto) {
    const { search, academicYearId } = queryDto;
    return paginate(this.projectBatchRepository, queryDto, {
      where: {
        name: search ? ILike(`%${search}%`) : undefined,
        academicYearId: academicYearId || undefined,
      },
      relations: { academicYear: true },
      select: {
        id: true,
        name: true,
        status: true,
        academicYearId: true,
        academicYear: { id: true, yearCode: true, status: true },
      },
      order: { academicYear: { yearCode: 'DESC' }, name: 'ASC' },
    });
  }

  async update(body: UpdateProjectBatchDto) {
    const ids = body.data.map((item) => item.id);
    this.validateUniqueValues(ids, 'Danh sách đợt đồ án không được trùng ID');

    const academicYearIds = [...new Set(body.data.map((item) => item.academicYearId))];
    await this.validateAcademicYears(academicYearIds);
    this.validateUniqueValues(
      body.data.map((item) => `${item.academicYearId}:${item.name.toLowerCase()}`),
      'Trong cùng năm học không được có nhiều đợt đồ án trùng tên',
    );

    const projectBatches = await this.projectBatchRepository.find({
      where: { id: In(ids) },
      select: { id: true, name: true, academicYearId: true, status: true },
    });

    if (projectBatches.length !== ids.length) {
      const foundIds = new Set(projectBatches.map((projectBatch) => projectBatch.id));
      const missingIds = ids.filter((id) => !foundIds.has(id));
      throw new NotFoundException(`Một hoặc nhiều đợt đồ án không tồn tại: ${missingIds.join(', ')}`);
    }

    const projectBatchMap = new Map(projectBatches.map((projectBatch) => [projectBatch.id, projectBatch]));
    const updatedProjectBatches = body.data.map((item) =>
      this.projectBatchRepository.merge(projectBatchMap.get(item.id)!, {
        name: item.name,
        academicYearId: item.academicYearId,
        status: item.status,
      }),
    );

    try {
      await this.projectBatchRepository.manager.transaction(async (manager) => {
        await manager.save(ProjectBatchEntity, updatedProjectBatches);
      });
    } catch (error) {
      this.handlePersistenceError(error);
    }

    return this.projectBatchRepository.find({
      where: { id: In(ids) },
      relations: { academicYear: true },
      select: {
        id: true,
        name: true,
        status: true,
        academicYearId: true,
        academicYear: { id: true, yearCode: true, status: true },
      },
      order: { academicYear: { yearCode: 'DESC' }, name: 'ASC' },
    });
  }

  async remove(ids: string[]) {
    this.validateUniqueValues(ids, 'Danh sách ID không được trùng lặp');

    const existingProjectBatches = await this.projectBatchRepository.find({
      where: { id: In(ids) },
      select: { id: true },
    });

    if (existingProjectBatches.length !== ids.length) {
      const existingIds = new Set(existingProjectBatches.map((projectBatch) => projectBatch.id));
      const missingIds = ids.filter((id) => !existingIds.has(id));
      throw new NotFoundException(`Một hoặc nhiều đợt đồ án không tồn tại: ${missingIds.join(', ')}`);
    }

    const result = await this.projectBatchRepository.delete({ id: In(ids) });
    if ((result.affected ?? 0) === 0) {
      throw new NotFoundException('Không tìm thấy đợt đồ án');
    }

    return ids;
  }

  private async findOneOrFail(id: string) {
    const projectBatch = await this.projectBatchRepository.findOne({
      where: { id },
      relations: { academicYear: true },
      select: {
        id: true,
        name: true,
        status: true,
        academicYearId: true,
        academicYear: { id: true, yearCode: true, status: true },
      },
    });

    if (!projectBatch) {
      throw new NotFoundException('Không tìm thấy đợt đồ án');
    }

    return projectBatch;
  }

  private async validateAcademicYears(academicYearIds: string[]) {
    const uniqueIds = [...new Set(academicYearIds)];
    const academicYears = await this.academicYearRepository.find({
      where: { id: In(uniqueIds) },
      select: { id: true },
    });

    if (academicYears.length !== uniqueIds.length) {
      const foundIds = new Set(academicYears.map((academicYear) => academicYear.id));
      const missingIds = uniqueIds.filter((id) => !foundIds.has(id));
      throw new NotFoundException(`Không tìm thấy năm học: ${missingIds.join(', ')}`);
    }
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
        throw new ConflictException('Đợt đồ án đã tồn tại trong năm học này');
      }
      if (driverError?.code === '23503') {
        throw new ConflictException('Năm học không tồn tại hoặc đợt đồ án đang được liên kết');
      }
    }

    throw error;
  }
}
