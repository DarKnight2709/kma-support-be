import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { ILike, Repository } from 'typeorm';
import { AcademicYearDto, AcademicYearQueryDto } from './academic-years.dto';
import { paginate } from 'src/shared/utils/paginate';

@Injectable()
export class AcademicYearsService {
  constructor(
    @InjectRepository(AcademicYearEntity)
    private readonly academicYearRepository: Repository<AcademicYearEntity>,
  ) {}

  async create(createAcademicYearDto: AcademicYearDto) {
    const academicYear = this.academicYearRepository.create(createAcademicYearDto);
    return await this.academicYearRepository.save(academicYear);
  }

  async findAll(queryDto: AcademicYearQueryDto) {
    return paginate(this.academicYearRepository, queryDto, {
      where: {
        yearCode: queryDto?.search ? ILike(`%${queryDto.search}%`) : undefined,
      },
      relations: {
        projectBatches: true,
        semesters: {
          children: true,
        },
      },
      select: {
        id: true,
        yearCode: true,
        status: true,
        projectBatches: {
          id: true,
          name: true,
          status: true,
        },
        semesters: {
          id: true,
          name: true,
          status: true,
          children: {
            id: true,
            name: true,
            status: true,
          },
        },
      },
      order: {
        yearCode: 'DESC',
      },
    });
  }

  async update(id: string, updateAcademicYearDto: AcademicYearDto) {
    const academicYear = await this.academicYearRepository.preload({
      id,
      yearCode: updateAcademicYearDto.yearCode,
      status: updateAcademicYearDto.status,
    });

    if (!academicYear) {
      throw new NotFoundException('Không tìm thấy năm học');
    }

    return await this.academicYearRepository.save(academicYear);
  }

  async remove(id: string) {
    const result = await this.academicYearRepository.delete(id);

    if (result.affected === 0) {
      throw new NotFoundException('Không tìm thấy năm học');
    }

    return { id };
  }
}
