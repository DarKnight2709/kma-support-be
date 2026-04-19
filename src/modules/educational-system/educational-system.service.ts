import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { EducationLevels } from 'src/shared/enums/education-levels.enum';
import { FindOptionsWhere, ILike, Not, Raw, Repository } from 'typeorm';
import {
  CreateEducationalSystemDto,
  QueryEducationalSystemDto,
  UpdateEducationalSystemDto,
} from './educational-system.dto';
import { paginate } from 'src/shared/utils/paginate';
import { buildSearchWhere } from 'src/shared/utils/build-search-where';

@Injectable()
export class EducationalSystemService {
  constructor(
    @InjectRepository(EducationalSystemEntity)
    private readonly educationalSystemRepository: Repository<EducationalSystemEntity>,
  ) {}

  async create({ code, ...rest }: CreateEducationalSystemDto) {
    const educationalSystem = this.educationalSystemRepository.create({
      ...rest,
      code: code.split(',').map((item) => item.trim()),
    });

    return await this.educationalSystemRepository.save(educationalSystem);
  }

  async findAll(queryDto: QueryEducationalSystemDto) {
    const { educationLevels, tuitions, isProject, search, page, limit } = queryDto;

    // base filter
    const baseWhere: FindOptionsWhere<EducationalSystemEntity> = {};

    if (educationLevels) {
      baseWhere.educationLevels = educationLevels;
    }

    if (tuitions) {
      baseWhere.tuitions = tuitions;
    }

    if (isProject !== undefined) {
      baseWhere.educationLevels = isProject ? EducationLevels.Project : Not(EducationLevels.Project);
    }

    // search
    let where: FindOptionsWhere<EducationalSystemEntity> | FindOptionsWhere<EducationalSystemEntity>[] = baseWhere;

    if (search) {
      const keyword = `%${search}%`;

      where = buildSearchWhere(baseWhere, [
        {
          field: 'educationLevels',
          condition: Raw((alias) => `CAST(${alias} AS TEXT) ILIKE :search`, {
            search: keyword,
          }),
        },
        {
          field: 'tuitions',
          condition: Raw((alias) => `CAST(${alias} AS TEXT) ILIKE :search`, { search: keyword }),
        },
        {
          field: 'studentCategory',
          condition: ILike(keyword),
        },
      ]);
    }

    return paginate(
      this.educationalSystemRepository,
      { page, limit },
      {
        where,
        order: {
          educationLevels: 'ASC',
          tuitions: 'ASC',
        },
      },
    );
  }

  async update(id: string, { code, ...updateEducationalSystemDto }: UpdateEducationalSystemDto) {
    const educationalSystem = await this.educationalSystemRepository.preload({
      id,
      studentCategory: updateEducationalSystemDto.studentCategory || '',
      countLecturer: updateEducationalSystemDto.countLecturer || 1,
      coefficient: updateEducationalSystemDto.coefficient || 1,
      nameClass: updateEducationalSystemDto.nameClass || '',
      educationLevels: updateEducationalSystemDto.educationLevels,
      tuitions: updateEducationalSystemDto.tuitions,
      code: code ? code.split(',').map((item) => item.trim()) : [],
    });

    if (!educationalSystem) {
      throw new NotFoundException('Không tìm thấy hệ đào tạo');
    }

    return await this.educationalSystemRepository.save(educationalSystem);
  }

  async hardRemove(id: string) {
    const result = await this.educationalSystemRepository.delete(id);
    if (result.affected === 0) {
      throw new NotFoundException('Không tìm thấy hệ đào tạo');
    }
    return { id };
  }
}
