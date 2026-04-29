import { ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { SubjectEntity } from 'src/database/entities/subject.entity';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { FindOptionsWhere, ILike, In, Repository } from 'typeorm';
import { CreateSubjectDto, QuerySubjectDto, UpdateSubjectDto } from './subject.dto';
import { paginate } from 'src/shared/utils/paginate';
import { buildSearchWhere } from 'src/shared/utils/build-search-where';

@Injectable()
export class SubjectService {
  private readonly logger = new Logger(SubjectService.name);

  constructor(
    @InjectRepository(SubjectEntity)
    private readonly subjectRepository: Repository<SubjectEntity>,
  ) {}

  async create(createSubjectDto: CreateSubjectDto, permission: CurrentPermissionType, isAdmin: boolean) {
    if (!isAdmin && !permission.scope.includes(createSubjectDto.facultyDepartmentId)) {
      throw new ForbiddenException('Bạn không có quyền thực hiện hành động này');
    }

    const subject = this.subjectRepository.create(createSubjectDto);

    return await this.subjectRepository.save(subject);
  }

  async findAll(queryDto: QuerySubjectDto, permission: CurrentPermissionType, isAdmin: boolean) {
    const { search, facultyDepartmentId } = queryDto;

    if (facultyDepartmentId && !isAdmin && !permission.scope.includes(facultyDepartmentId)) {
      throw new ForbiddenException('Bạn không có quyền thực hiện hành động này');
    }

    const whereConditions: FindOptionsWhere<SubjectEntity> | FindOptionsWhere<SubjectEntity>[] | undefined = {
      facultyDepartmentId: !isAdmin ? In(permission.scope) : undefined,
    };

    if (facultyDepartmentId) {
      whereConditions.facultyDepartmentId = facultyDepartmentId;
    }

    return paginate(this.subjectRepository, queryDto, {
      where: buildSearchWhere(whereConditions, [
        {
          field: 'name',
          condition: ILike(`%${search || ''}%`),
        },
        {
          field: 'code',
          condition: ILike(`%${search || ''}%`),
        },
      ]),
      relations: {
        facultyDepartment: true,
        headOfDepartment: true,
      },
      order: {
        createdAt: 'DESC',
      },
    });
  }

  async update(id: string, updateSubjectDto: UpdateSubjectDto, permission: CurrentPermissionType, isAdmin: boolean) {
    if (
      !isAdmin &&
      updateSubjectDto.facultyDepartmentId &&
      !permission.scope.includes(updateSubjectDto.facultyDepartmentId)
    ) {
      throw new ForbiddenException('Bạn không có quyền thực hiện hành động này');
    }

    const subject = await this.subjectRepository.preload({
      id,
      code: updateSubjectDto.code,
      name: updateSubjectDto.name,
      description: updateSubjectDto.description || '',
      headOfDepartmentId: updateSubjectDto.headOfDepartmentId || null,
    });

    if (!subject) {
      throw new NotFoundException('Không tìm thấy bộ môn');
    }

    if (!isAdmin && !permission.scope.includes(subject.facultyDepartmentId)) {
      throw new ForbiddenException('Bạn không có quyền thực hiện hành động này');
    }

    subject.facultyDepartmentId = updateSubjectDto.facultyDepartmentId;

    return await this.subjectRepository.save(subject);
  }
}
