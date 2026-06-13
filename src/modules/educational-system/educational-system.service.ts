import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { EducationLevels } from 'src/shared/enums/education-levels.enum';
import { buildSearchWhere } from 'src/shared/utils/build-search-where';
import { paginate } from 'src/shared/utils/paginate';
import { FindOptionsWhere, ILike, In, Not, QueryFailedError, Raw, Repository } from 'typeorm';
import {
  CreateEducationalSystemDto,
  QueryEducationalSystemDto,
  UpdateEducationalSystemDto,
} from './educational-system.dto';

@Injectable()
export class EducationalSystemService {
  constructor(
    @InjectRepository(EducationalSystemEntity)
    private readonly educationalSystemRepository: Repository<EducationalSystemEntity>,
  ) {}

  async create(dto: CreateEducationalSystemDto) {
    try {
      const educationalSystem = this.educationalSystemRepository.create(this.toEntityPayload(dto));
      return await this.educationalSystemRepository.save(educationalSystem);
    } catch (error) {
      this.handlePersistenceError(error);
    }
  }

  async findAll(queryDto: QueryEducationalSystemDto) {
    const { educationLevels, tuitions, isProject, search } = queryDto;
    const baseWhere: FindOptionsWhere<EducationalSystemEntity> = {
      educationLevels: educationLevels || undefined,
      tuitions: tuitions || undefined,
    };

    if (isProject !== undefined) {
      baseWhere.educationLevels = isProject ? EducationLevels.Project : Not(EducationLevels.Project);
    }

    return paginate(this.educationalSystemRepository, queryDto, {
      where: buildSearchWhere(
        baseWhere,
        search
          ? [
              {
                field: 'educationLevels',
                condition: Raw((alias) => `CAST(${alias} AS TEXT) ILIKE :search`, { search: `%${search}%` }),
              },
              {
                field: 'tuitions',
                condition: Raw((alias) => `CAST(${alias} AS TEXT) ILIKE :search`, { search: `%${search}%` }),
              },
              { field: 'studentCategory', condition: ILike(`%${search}%`) },
              { field: 'nameClass', condition: ILike(`%${search}%`) },
            ]
          : [],
      ),
      select: {
        id: true,
        code: true,
        nameClass: true,
        countLecturer: true,
        educationLevels: true,
        tuitions: true,
        coefficient: true,
        officeHoursCoefficient: true,
        outsideOfficeHoursCoefficient: true,
        studentCategory: true,
      },
      order: { educationLevels: 'ASC', tuitions: 'ASC', studentCategory: 'ASC' },
    });
  }

  async update(body: UpdateEducationalSystemDto) {
    const ids = body.data.map((item) => item.id);
    this.validateUniqueValues(ids, 'Danh sách hệ đào tạo không được trùng ID');
    this.validateUniqueValues(
      body.data.map((item) => `${item.educationLevels}:${item.tuitions}:${item.studentCategory ?? ''}`.toLowerCase()),
      'Không được cập nhật trùng hệ đào tạo, học phí và loại sinh viên trong cùng danh sách',
    );

    const educationalSystems = await this.educationalSystemRepository.find({
      where: { id: In(ids) },
      select: {
        id: true,
        code: true,
        nameClass: true,
        countLecturer: true,
        educationLevels: true,
        tuitions: true,
        coefficient: true,
        officeHoursCoefficient: true,
        outsideOfficeHoursCoefficient: true,
        studentCategory: true,
      },
    });

    if (educationalSystems.length !== ids.length) {
      const foundIds = new Set(educationalSystems.map((educationalSystem) => educationalSystem.id));
      const missingIds = ids.filter((id) => !foundIds.has(id));
      throw new NotFoundException(`Một hoặc nhiều hệ đào tạo không tồn tại: ${missingIds.join(', ')}`);
    }

    const educationalSystemMap = new Map(
      educationalSystems.map((educationalSystem) => [educationalSystem.id, educationalSystem]),
    );
    const updatedEducationalSystems = body.data.map((item) =>
      this.educationalSystemRepository.merge(educationalSystemMap.get(item.id)!, this.toEntityPayload(item)),
    );

    try {
      await this.educationalSystemRepository.manager.transaction(async (manager) => {
        await manager.save(EducationalSystemEntity, updatedEducationalSystems);
        for (const educationalSystem of updatedEducationalSystems) {
          await manager
            .createQueryBuilder()
            .update(StandardEntity)
            .set({
              overtimeCoefficient: () =>
                `CASE WHEN "is_outside_office_hours" THEN ${Number(
                  educationalSystem.outsideOfficeHoursCoefficient,
                )} ELSE ${Number(educationalSystem.officeHoursCoefficient)} END`,
              standardHours: () =>
                `"actual_hours" * "crowd_class_coefficient" * ` +
                `(CASE WHEN "is_outside_office_hours" THEN ${Number(
                  educationalSystem.outsideOfficeHoursCoefficient,
                )} ELSE ${Number(educationalSystem.officeHoursCoefficient)} END) * ${Number(
                  educationalSystem.coefficient,
                )}`,
            })
            .where('"educational_system_id" = :educationalSystemId', {
              educationalSystemId: educationalSystem.id,
            })
            .execute();
        }
      });
    } catch (error) {
      this.handlePersistenceError(error);
    }

    return this.educationalSystemRepository.find({
      where: { id: In(ids) },
      order: { educationLevels: 'ASC', tuitions: 'ASC', studentCategory: 'ASC' },
    });
  }

  async remove(ids: string[]) {
    this.validateUniqueValues(ids, 'Danh sách ID không được trùng lặp');

    const existingEducationalSystems = await this.educationalSystemRepository.find({
      where: { id: In(ids) },
      select: { id: true },
    });

    if (existingEducationalSystems.length !== ids.length) {
      const existingIds = new Set(existingEducationalSystems.map((educationalSystem) => educationalSystem.id));
      const missingIds = ids.filter((id) => !existingIds.has(id));
      throw new NotFoundException(`Một hoặc nhiều hệ đào tạo không tồn tại: ${missingIds.join(', ')}`);
    }

    const result = await this.educationalSystemRepository.delete({ id: In(ids) });
    if ((result.affected ?? 0) === 0) {
      throw new NotFoundException('Không tìm thấy hệ đào tạo');
    }

    return ids;
  }

  private toEntityPayload(dto: CreateEducationalSystemDto) {
    return {
      code: this.normalizeCode(dto.code),
      studentCategory: dto.studentCategory ?? '',
      countLecturer: dto.countLecturer,
      coefficient: dto.coefficient,
      officeHoursCoefficient: dto.officeHoursCoefficient,
      outsideOfficeHoursCoefficient: dto.outsideOfficeHoursCoefficient,
      nameClass: dto.nameClass ?? '',
      educationLevels: dto.educationLevels,
      tuitions: dto.tuitions,
    };
  }

  private normalizeCode(code: string[]) {
    return Array.from(new Set(code.map((item) => item.trim()).filter(Boolean)));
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
        throw new ConflictException('Hệ đào tạo đã tồn tại');
      }
      if (driverError?.code === '23503') {
        throw new ConflictException('Hệ đào tạo đang được liên kết với dữ liệu khác');
      }
    }

    throw error;
  }
}
