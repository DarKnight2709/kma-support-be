import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { SubjectEntity } from 'src/database/entities/subject.entity';
import { UserEntity } from 'src/database/entities/user.entity';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { buildSearchWhere } from 'src/shared/utils/build-search-where';
import { paginate } from 'src/shared/utils/paginate';
import { FindOptionsWhere, ILike, In, QueryFailedError, Repository } from 'typeorm';
import { BatchUpdateSubjectDto, CreateSubjectDto, QuerySubjectDto } from './subject.dto';

@Injectable()
export class SubjectService {
  constructor(
    @InjectRepository(SubjectEntity)
    private readonly subjectRepository: Repository<SubjectEntity>,
    @InjectRepository(FacultyDepartmentEntity)
    private readonly facultyDepartmentRepository: Repository<FacultyDepartmentEntity>,
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
  ) {}

  async create(createSubjectDto: CreateSubjectDto, permission: CurrentPermissionType, isAdmin: boolean) {
    this.assertFacultyPermission(isAdmin, permission.scope, [createSubjectDto.facultyDepartmentId]);
    await this.validateRelations([createSubjectDto]);

    try {
      const subject = this.subjectRepository.create(this.toEntityPayload(createSubjectDto));
      const savedSubject = await this.subjectRepository.save(subject);
      return this.findOneOrFail(savedSubject.id);
    } catch (error) {
      this.handlePersistenceError(error);
    }
  }

  async findAll(queryDto: QuerySubjectDto, permission: CurrentPermissionType, isAdmin: boolean) {
    const { search, facultyDepartmentId } = queryDto;
    if (facultyDepartmentId) {
      this.assertFacultyPermission(isAdmin, permission.scope, [facultyDepartmentId]);
    }

    const baseWhere: FindOptionsWhere<SubjectEntity> = {
      facultyDepartmentId: facultyDepartmentId || (!isAdmin ? In(permission.scope) : undefined),
    };

    return paginate(this.subjectRepository, queryDto, {
      where: buildSearchWhere(
        baseWhere,
        search
          ? [
              { field: 'name', condition: ILike(`%${search}%`) },
              { field: 'code', condition: ILike(`%${search}%`) },
            ]
          : [],
      ),
      relations: { facultyDepartment: true, headOfDepartment: true },
      select: {
        id: true,
        code: true,
        name: true,
        description: true,
        facultyDepartmentId: true,
        headOfDepartmentId: true,
        facultyDepartment: { id: true, name: true, code: true, isFaculty: true },
        headOfDepartment: { id: true, fullName: true, code: true },
      },
      order: { code: 'DESC' },
    });
  }

  async update(body: BatchUpdateSubjectDto, permission: CurrentPermissionType, isAdmin: boolean) {
    const ids = body.data.map((item) => item.id);
    this.validateUniqueValues(ids, 'Danh sách bộ môn không được trùng ID');
    this.validateUniqueValues(
      body.data.map((item) => item.code.toLowerCase()),
      'Mã bộ môn trong danh sách cập nhật không được trùng lặp',
    );
    this.assertFacultyPermission(
      isAdmin,
      permission.scope,
      body.data.map((item) => item.facultyDepartmentId),
    );
    await this.validateRelations(body.data);

    const subjects = await this.subjectRepository.find({
      where: { id: In(ids), ...(!isAdmin ? { facultyDepartmentId: In(permission.scope) } : {}) },
      select: {
        id: true,
        code: true,
        name: true,
        description: true,
        facultyDepartmentId: true,
        headOfDepartmentId: true,
      },
    });

    if (subjects.length !== ids.length) {
      const foundIds = new Set(subjects.map((subject) => subject.id));
      const missingIds = ids.filter((id) => !foundIds.has(id));
      throw new NotFoundException(`Một hoặc nhiều bộ môn không tồn tại hoặc không có quyền: ${missingIds.join(', ')}`);
    }

    const subjectMap = new Map(subjects.map((subject) => [subject.id, subject]));
    const updatedSubjects = body.data.map((item) =>
      this.subjectRepository.merge(subjectMap.get(item.id)!, this.toEntityPayload(item)),
    );

    try {
      await this.subjectRepository.manager.transaction(async (manager) => {
        await manager.save(SubjectEntity, updatedSubjects);
      });
    } catch (error) {
      this.handlePersistenceError(error);
    }

    return this.subjectRepository.find({
      where: { id: In(ids) },
      relations: { facultyDepartment: true, headOfDepartment: true },
      select: {
        id: true,
        code: true,
        name: true,
        description: true,
        facultyDepartmentId: true,
        headOfDepartmentId: true,
        facultyDepartment: { id: true, name: true, code: true, isFaculty: true },
        headOfDepartment: { id: true, fullName: true, code: true },
      },
      order: { code: 'DESC' },
    });
  }

  async remove(ids: string[], permission: CurrentPermissionType, isAdmin: boolean) {
    this.validateUniqueValues(ids, 'Danh sách ID không được trùng lặp');

    const subjects = await this.subjectRepository.find({
      where: { id: In(ids), ...(!isAdmin ? { facultyDepartmentId: In(permission.scope) } : {}) },
      select: { id: true },
    });

    if (subjects.length !== ids.length) {
      const foundIds = new Set(subjects.map((subject) => subject.id));
      const missingIds = ids.filter((id) => !foundIds.has(id));
      throw new NotFoundException(`Một hoặc nhiều bộ môn không tồn tại hoặc không có quyền: ${missingIds.join(', ')}`);
    }

    const result = await this.subjectRepository.delete({ id: In(ids) });
    if ((result.affected ?? 0) === 0) {
      throw new NotFoundException('Không tìm thấy bộ môn');
    }

    return ids;
  }

  private async findOneOrFail(id: string) {
    const subject = await this.subjectRepository.findOne({
      where: { id },
      relations: { facultyDepartment: true, headOfDepartment: true },
      select: {
        id: true,
        code: true,
        name: true,
        description: true,
        facultyDepartmentId: true,
        headOfDepartmentId: true,
        facultyDepartment: { id: true, name: true, code: true, isFaculty: true },
        headOfDepartment: { id: true, fullName: true, code: true },
      },
    });

    if (!subject) {
      throw new NotFoundException('Không tìm thấy bộ môn');
    }

    return subject;
  }

  private toEntityPayload(dto: CreateSubjectDto) {
    return {
      code: dto.code,
      name: dto.name,
      description: dto.description ?? '',
      facultyDepartmentId: dto.facultyDepartmentId,
      headOfDepartmentId: dto.headOfDepartmentId ?? null,
    };
  }

  private async validateRelations(items: CreateSubjectDto[]) {
    const facultyDepartmentIds = [...new Set(items.map((item) => item.facultyDepartmentId))];
    const headOfDepartmentIds = [...new Set(items.map((item) => item.headOfDepartmentId).filter(Boolean))] as string[];

    const [facultyDepartments, users] = await Promise.all([
      this.facultyDepartmentRepository.find({
        where: { id: In(facultyDepartmentIds) },
        select: { id: true, isFaculty: true },
      }),
      headOfDepartmentIds.length
        ? this.userRepository.find({ where: { id: In(headOfDepartmentIds) }, select: { id: true } })
        : Promise.resolve([]),
    ]);

    if (facultyDepartments.length !== facultyDepartmentIds.length) {
      const foundIds = new Set(facultyDepartments.map((facultyDepartment) => facultyDepartment.id));
      const missingIds = facultyDepartmentIds.filter((id) => !foundIds.has(id));
      throw new NotFoundException(`Không tìm thấy khoa/phòng ban: ${missingIds.join(', ')}`);
    }

    if (headOfDepartmentIds.length && users.length !== headOfDepartmentIds.length) {
      const foundIds = new Set(users.map((user) => user.id));
      const missingIds = headOfDepartmentIds.filter((id) => !foundIds.has(id));
      throw new NotFoundException(`Không tìm thấy trưởng bộ môn: ${missingIds.join(', ')}`);
    }
  }

  private assertFacultyPermission(isAdmin: boolean, scope: string[], facultyIds: (string | null | undefined)[]): void {
    if (isAdmin) return;

    const hasViolation = facultyIds.filter(Boolean).some((id) => !scope.includes(id!));
    if (hasViolation) {
      throw new ForbiddenException('Bạn không có quyền thực hiện hành động này');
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
        throw new ConflictException('Mã bộ môn đã tồn tại');
      }
      if (driverError?.code === '23503') {
        throw new ConflictException('Dữ liệu liên kết không tồn tại hoặc bộ môn đang được liên kết');
      }
    }

    throw error;
  }
}
