import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { CourseEntity } from 'src/database/entities/course.entity';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { SemesterEntity } from 'src/database/entities/semester.entity';
import { SubjectEntity } from 'src/database/entities/subject.entity';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { buildSearchWhere } from 'src/shared/utils/build-search-where';
import { paginate } from 'src/shared/utils/paginate';
import resolveFacultyScope from 'src/shared/utils/resolveFacultyScope';
import { FindOptionsWhere, ILike, In, QueryFailedError, Repository } from 'typeorm';
import { CourseDto, QueryCourseDto, UpdateCourseDto } from './course.dto';

@Injectable()
export class CourseService {
  constructor(
    @InjectRepository(CourseEntity)
    private readonly courseRepository: Repository<CourseEntity>,
    @InjectRepository(FacultyDepartmentEntity)
    private readonly facultyDepartmentRepository: Repository<FacultyDepartmentEntity>,
    @InjectRepository(SubjectEntity)
    private readonly subjectRepository: Repository<SubjectEntity>,
    @InjectRepository(SemesterEntity)
    private readonly semesterRepository: Repository<SemesterEntity>,
  ) {}

  async create(createCourseDto: CourseDto, permission: CurrentPermissionType, isAdmin: boolean) {
    this.assertFacultyPermission(isAdmin, permission.scope, [createCourseDto.facultyDepartmentId]);
    await this.validateRelations([createCourseDto]);

    try {
      const course = this.courseRepository.create(this.toEntityPayload(createCourseDto));
      const savedCourse = await this.courseRepository.save(course);
      return this.findOneOrFail(savedCourse.id);
    } catch (error) {
      this.handlePersistenceError(error);
    }
  }

  async findAll(queryDto: QueryCourseDto, permission: CurrentPermissionType, isAdmin: boolean) {
    const { search, facultyDepartmentId, subjectId, semesterId } = queryDto;

    if (facultyDepartmentId) {
      this.assertFacultyPermission(isAdmin, permission.scope, [facultyDepartmentId]);
    }

    const baseWhere: FindOptionsWhere<CourseEntity> = {
      facultyDepartmentId: resolveFacultyScope(isAdmin, permission.scope, facultyDepartmentId),
      subjectId: subjectId || undefined,
      semesterId: semesterId || undefined,
    };

    return paginate(this.courseRepository, queryDto, {
      where: buildSearchWhere(
        baseWhere,
        search
          ? [
              { field: 'courseCode', condition: ILike(`%${search}%`) },
              { field: 'courseName', condition: ILike(`%${search}%`) },
            ]
          : [],
      ),
      relations: { facultyDepartment: true, subject: true, semester: true },
      select: {
        id: true,
        courseCode: true,
        courseName: true,
        credits: true,
        description: true,
        facultyDepartmentId: true,
        subjectId: true,
        semesterId: true,
        facultyDepartment: { id: true, name: true, code: true },
        subject: { id: true, name: true, code: true },
        semester: { id: true, name: true },
      },
      order: { courseName: 'ASC' },
    });
  }

  async update(body: UpdateCourseDto, permission: CurrentPermissionType, isAdmin: boolean) {
    const ids = body.data.map((item) => item.id);
    this.validateUniqueValues(ids, 'Danh sách học phần không được trùng ID');
    this.validateUniqueValues(
      body.data.map((item) => item.courseCode.toLowerCase()),
      'Mã học phần trong danh sách cập nhật không được trùng lặp',
    );
    this.assertFacultyPermission(
      isAdmin,
      permission.scope,
      body.data.map((item) => item.facultyDepartmentId),
    );
    await this.validateRelations(body.data);

    const courses = await this.courseRepository.find({
      where: { id: In(ids), facultyDepartmentId: resolveFacultyScope(isAdmin, permission.scope) },
      select: {
        id: true,
        courseCode: true,
        courseName: true,
        credits: true,
        description: true,
        semesterId: true,
        subjectId: true,
        facultyDepartmentId: true,
      },
    });

    if (courses.length !== ids.length) {
      const foundIds = new Set(courses.map((course) => course.id));
      const missingIds = ids.filter((id) => !foundIds.has(id));
      throw new NotFoundException(
        `Một hoặc nhiều học phần không tồn tại hoặc không có quyền: ${missingIds.join(', ')}`,
      );
    }

    const courseMap = new Map(courses.map((course) => [course.id, course]));
    const updatedCourses = body.data.map((item) =>
      this.courseRepository.merge(courseMap.get(item.id)!, this.toEntityPayload(item)),
    );

    try {
      await this.courseRepository.manager.transaction(async (manager) => {
        await manager.save(CourseEntity, updatedCourses);
      });
    } catch (error) {
      this.handlePersistenceError(error);
    }

    return this.courseRepository.find({
      where: { id: In(ids) },
      relations: { facultyDepartment: true, subject: true, semester: true },
      select: {
        id: true,
        courseCode: true,
        courseName: true,
        credits: true,
        description: true,
        facultyDepartmentId: true,
        subjectId: true,
        semesterId: true,
        facultyDepartment: { id: true, name: true, code: true },
        subject: { id: true, name: true, code: true },
        semester: { id: true, name: true },
      },
      order: { courseName: 'ASC' },
    });
  }

  async remove(ids: string[], permission: CurrentPermissionType, isAdmin: boolean) {
    this.validateUniqueValues(ids, 'Danh sách ID không được trùng lặp');

    const courses = await this.courseRepository.find({
      where: { id: In(ids), facultyDepartmentId: resolveFacultyScope(isAdmin, permission.scope) },
      select: { id: true },
    });

    if (courses.length !== ids.length) {
      const foundIds = new Set(courses.map((course) => course.id));
      const missingIds = ids.filter((id) => !foundIds.has(id));
      throw new NotFoundException(
        `Một hoặc nhiều học phần không tồn tại hoặc không có quyền: ${missingIds.join(', ')}`,
      );
    }

    const result = await this.courseRepository.delete({ id: In(ids) });
    if ((result.affected ?? 0) === 0) {
      throw new NotFoundException('Không tìm thấy học phần');
    }

    return ids;
  }

  private async findOneOrFail(id: string) {
    const course = await this.courseRepository.findOne({
      where: { id },
      relations: { facultyDepartment: true, subject: true, semester: true },
      select: {
        id: true,
        courseCode: true,
        courseName: true,
        credits: true,
        description: true,
        facultyDepartmentId: true,
        subjectId: true,
        semesterId: true,
        facultyDepartment: { id: true, name: true, code: true },
        subject: { id: true, name: true, code: true },
        semester: { id: true, name: true },
      },
    });

    if (!course) {
      throw new NotFoundException('Không tìm thấy học phần');
    }

    return course;
  }

  private toEntityPayload(dto: CourseDto) {
    return {
      courseCode: dto.courseCode,
      courseName: dto.courseName,
      credits: dto.credits,
      description: dto.description ?? '',
      semesterId: dto.semesterId ?? null,
      subjectId: dto.subjectId ?? null,
      facultyDepartmentId: dto.facultyDepartmentId ?? null,
    };
  }

  private async validateRelations(items: CourseDto[]) {
    const facultyDepartmentIds = [
      ...new Set(items.map((item) => item.facultyDepartmentId).filter(Boolean)),
    ] as string[];
    const subjectIds = [...new Set(items.map((item) => item.subjectId).filter(Boolean))] as string[];
    const semesterIds = [...new Set(items.map((item) => item.semesterId).filter(Boolean))] as string[];

    await Promise.all([
      this.assertExistingIds(this.facultyDepartmentRepository, facultyDepartmentIds, 'Không tìm thấy khoa/phòng ban'),
      this.assertExistingIds(this.semesterRepository, semesterIds, 'Không tìm thấy kỳ học'),
      this.validateSubjects(subjectIds, items),
    ]);
  }

  private async validateSubjects(subjectIds: string[], items: CourseDto[]) {
    if (!subjectIds.length) return;

    const subjects = await this.subjectRepository.find({
      where: { id: In(subjectIds) },
      select: { id: true, facultyDepartmentId: true },
    });

    if (subjects.length !== subjectIds.length) {
      const foundIds = new Set(subjects.map((subject) => subject.id));
      const missingIds = subjectIds.filter((id) => !foundIds.has(id));
      throw new NotFoundException(`Không tìm thấy bộ môn: ${missingIds.join(', ')}`);
    }

    const subjectMap = new Map(subjects.map((subject) => [subject.id, subject]));
    const invalidItem = items.find(
      (item) =>
        item.subjectId &&
        item.facultyDepartmentId &&
        subjectMap.get(item.subjectId)?.facultyDepartmentId !== item.facultyDepartmentId,
    );

    if (invalidItem) {
      throw new BadRequestException('Bộ môn không thuộc khoa/phòng ban phụ trách học phần');
    }
  }

  private async assertExistingIds<T extends { id: string }>(repository: Repository<T>, ids: string[], message: string) {
    if (!ids.length) return;

    const rows = await repository.find({ where: { id: In(ids) } as any, select: { id: true } as any });
    if (rows.length !== ids.length) {
      const foundIds = new Set(rows.map((row) => row.id));
      const missingIds = ids.filter((id) => !foundIds.has(id));
      throw new NotFoundException(`${message}: ${missingIds.join(', ')}`);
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
        throw new ConflictException('Học phần đã tồn tại');
      }
      if (driverError?.code === '23503') {
        throw new ConflictException('Dữ liệu liên kết không tồn tại hoặc học phần đang được liên kết');
      }
    }

    throw error;
  }
}
