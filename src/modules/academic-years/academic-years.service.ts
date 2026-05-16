import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { paginate } from 'src/shared/utils/paginate';
import { ILike, In, QueryFailedError, Repository } from 'typeorm';
import { AcademicYearDto, AcademicYearQueryDto, UpdateAcademicYearDto } from './academic-years.dto';

@Injectable()
export class AcademicYearsService {
  constructor(
    @InjectRepository(AcademicYearEntity)
    private readonly academicYearRepository: Repository<AcademicYearEntity>,
  ) {}

  async create(createAcademicYearDto: AcademicYearDto) {
    try {
      const academicYear = this.academicYearRepository.create(createAcademicYearDto);
      return await this.academicYearRepository.save(academicYear);
    } catch (error) {
      this.handlePersistenceError(error);
    }
  }

  async findAll(queryDto: AcademicYearQueryDto) {
    const { search } = queryDto;
    return paginate(this.academicYearRepository, queryDto, {
      where: search ? { yearCode: ILike(`%${search}%`) } : undefined,
      select: {
        id: true,
        yearCode: true,
        status: true,
      },
      order: { yearCode: 'DESC' },
    });
  }

  async update(body: UpdateAcademicYearDto) {
    const ids = body.data.map((item) => item.id);
    this.validateUniqueValues(ids, 'Danh sách năm học không được trùng ID');
    this.validateUniqueValues(
      body.data.map((item) => item.yearCode.toLowerCase()),
      'Mã năm học trong danh sách cập nhật không được trùng lặp',
    );

    const academicYears = await this.academicYearRepository.find({
      where: { id: In(ids) },
      select: { id: true, yearCode: true, status: true },
    });

    if (academicYears.length !== ids.length) {
      const foundIds = new Set(academicYears.map((academicYear) => academicYear.id));
      const missingIds = ids.filter((id) => !foundIds.has(id));
      throw new NotFoundException(`Một hoặc nhiều năm học không tồn tại: ${missingIds.join(', ')}`);
    }

    const academicYearMap = new Map(academicYears.map((academicYear) => [academicYear.id, academicYear]));
    const updatedAcademicYears = body.data.map((item) =>
      this.academicYearRepository.merge(academicYearMap.get(item.id)!, {
        yearCode: item.yearCode,
        status: item.status,
      }),
    );

    try {
      await this.academicYearRepository.manager.transaction(async (manager) => {
        await manager.save(AcademicYearEntity, updatedAcademicYears);
      });
    } catch (error) {
      this.handlePersistenceError(error);
    }

    return this.academicYearRepository.find({
      where: { id: In(ids) },
      relations: { projectBatches: true, semesters: true },
      select: {
        id: true,
        yearCode: true,
        status: true,
        projectBatches: { id: true, name: true, status: true },
        semesters: { id: true, name: true, status: true },
      },
      order: { yearCode: 'DESC' },
    });
  }

  async remove(ids: string[]) {
    this.validateUniqueValues(ids, 'Danh sách ID không được trùng lặp');

    const existingAcademicYears = await this.academicYearRepository.find({
      where: { id: In(ids) },
      select: { id: true },
    });

    if (existingAcademicYears.length !== ids.length) {
      const existingIds = new Set(existingAcademicYears.map((academicYear) => academicYear.id));
      const missingIds = ids.filter((id) => !existingIds.has(id));
      throw new NotFoundException(`Một hoặc nhiều năm học không tồn tại: ${missingIds.join(', ')}`);
    }

    const result = await this.academicYearRepository.delete({ id: In(ids) });
    if ((result.affected ?? 0) === 0) {
      throw new NotFoundException('Không tìm thấy năm học');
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
        throw new ConflictException('Năm học đã tồn tại');
      }
      if (driverError?.code === '23503') {
        throw new ConflictException('Năm học đang được liên kết với dữ liệu khác');
      }
    }

    throw error;
  }
}
