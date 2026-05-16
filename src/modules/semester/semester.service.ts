import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { SemesterEntity } from 'src/database/entities/semester.entity';
import { paginate } from 'src/shared/utils/paginate';
import { ILike, In, QueryFailedError, Repository } from 'typeorm';
import { SemesterDto, SemesterQueryDto, UpdateSemesterDto } from './semester.dto';

@Injectable()
export class SemesterService {
  constructor(
    @InjectRepository(SemesterEntity)
    private readonly semesterRepository: Repository<SemesterEntity>,
    @InjectRepository(AcademicYearEntity)
    private readonly academicYearRepository: Repository<AcademicYearEntity>,
  ) {}

  async create(createSemesterDto: SemesterDto) {
    await this.validateAcademicYear(createSemesterDto.academicYearId);

    try {
      const semester = this.semesterRepository.create(createSemesterDto);
      const savedSemester = await this.semesterRepository.save(semester);

      return this.findOneOrFail(savedSemester.id);
    } catch (error) {
      this.handlePersistenceError(error);
    }
  }

  async findAll(queryDto: SemesterQueryDto) {
    const { search, academicYearId } = queryDto;
    return paginate(this.semesterRepository, queryDto, {
      where: {
        name: search ? ILike(`%${search}%`) : undefined,
        academicYearId: academicYearId || undefined,
      },
      relations: { academicYear: true },
      select: {
        id: true,
        name: true,
        academicYearId: true,
        status: true,
        academicYear: { id: true, yearCode: true, status: true },
      },
      order: { academicYear: { yearCode: 'DESC' }, name: 'ASC' },
    });
  }

  async update(body: UpdateSemesterDto) {
    const ids = body.data.map((item) => item.id);
    this.validateUniqueValues(ids, 'Danh sách kì học cập nhật không được trùng ID');

    const academicYearIds = [...new Set(body.data.map((item) => item.academicYearId))];
    await this.validateAcademicYears(academicYearIds);
    this.validateUniqueSemesterKeys(body.data);

    const semesters = await this.semesterRepository.find({
      where: {
        id: In(ids),
      },
      select: {
        id: true,
        name: true,
        academicYearId: true,
        status: true,
      },
    });

    if (semesters.length !== ids.length) {
      const foundIds = new Set(semesters.map((semester) => semester.id));
      const missingIds = ids.filter((id) => !foundIds.has(id));
      throw new NotFoundException(`Một hoặc nhiều kì học không tồn tại: ${missingIds.join(', ')}`);
    }

    const semesterMap = new Map(semesters.map((semester) => [semester.id, semester]));

    const updatedSemesters = body.data.map((item) => {
      const semester = semesterMap.get(item.id);

      if (!semester) {
        throw new NotFoundException(`Không tìm thấy kì học ${item.id}`);
      }

      return this.semesterRepository.merge(semester, {
        name: item.name,
        academicYearId: item.academicYearId,
        status: item.status,
      });
    });

    try {
      await this.semesterRepository.manager.transaction(async (manager) => {
        await manager.save(SemesterEntity, updatedSemesters);
      });
    } catch (error) {
      this.handlePersistenceError(error);
    }

    return this.semesterRepository.find({
      where: {
        id: In(ids),
      },
      relations: {
        academicYear: true,
      },
      select: {
        id: true,
        name: true,
        academicYearId: true,
        status: true,
        academicYear: {
          id: true,
          yearCode: true,
          status: true,
        },
      },
      order: {
        academicYear: {
          yearCode: 'DESC',
        },
        name: 'ASC',
      },
    });
  }

  async remove(ids: string[]) {
    this.validateUniqueValues(ids, 'Danh sách ID không được trùng lặp');

    const existingSemesters = await this.semesterRepository.find({
      where: { id: In(ids) },
      select: { id: true },
    });

    if (existingSemesters.length !== ids.length) {
      const existingIds = new Set(existingSemesters.map((semester) => semester.id));
      const missingIds = ids.filter((id) => !existingIds.has(id));
      throw new NotFoundException(`Một hoặc nhiều kì học không tồn tại: ${missingIds.join(', ')}`);
    }

    const result = await this.semesterRepository.delete({
      id: In(ids),
    });

    if ((result.affected ?? 0) === 0) {
      throw new NotFoundException('Không tìm thấy kì học');
    }

    return ids;
  }

  private async findOneOrFail(id: string) {
    const semester = await this.semesterRepository.findOne({
      where: { id },
      relations: {
        academicYear: true,
      },
      select: {
        id: true,
        name: true,
        academicYearId: true,
        status: true,
        academicYear: {
          id: true,
          yearCode: true,
          status: true,
        },
      },
    });

    if (!semester) {
      throw new NotFoundException('Không tìm thấy kì học');
    }

    return semester;
  }

  private async validateAcademicYear(academicYearId: string) {
    await this.validateAcademicYears([academicYearId]);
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

  private validateUniqueSemesterKeys(data: UpdateSemesterDto['data']) {
    const keys = data.map((item) => `${item.academicYearId}:${item.name.toLowerCase()}`);
    this.validateUniqueValues(keys, 'Trong cùng năm học không được có nhiều kì học trùng tên');
  }

  private handlePersistenceError(error: unknown): never {
    if (error instanceof QueryFailedError) {
      const driverError = error.driverError as { code?: string };

      if (driverError?.code === '23505') {
        throw new ConflictException('Kì học đã tồn tại trong năm học này');
      }

      if (driverError?.code === '23503') {
        throw new ConflictException('Năm học không tồn tại hoặc dữ liệu đang được liên kết');
      }
    }

    throw error;
  }
}
