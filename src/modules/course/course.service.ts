import { ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { CourseEntity } from 'src/database/entities/course.entity';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { SubjectEntity } from 'src/database/entities/subject.entity';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { FindOptionsWhere, ILike, Repository } from 'typeorm';
import { CourseDto, QueryCourseDto } from './course.dto';
import { SemesterEntity } from 'src/database/entities/semester.entity';
import resolveFacultyScope from 'src/shared/utils/resolveFacultyScope';
import { paginate } from 'src/shared/utils/paginate';
import { buildSearchWhere } from 'src/shared/utils/build-search-where';

@Injectable()
export class CourseService {
  private readonly logger = new Logger(CourseService.name);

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
    if (
      !isAdmin &&
      createCourseDto.facultyDepartmentId &&
      permission.scope.includes(createCourseDto.facultyDepartmentId)
    ) {
      throw new ForbiddenException('Không có quyền tạo học phần cho khoa này');
    }

    // Kiểm tra kì học tồn tại nếu có
    if (createCourseDto.semesterId) {
      const semester = await this.semesterRepository.existsBy({
        id: createCourseDto.semesterId,
      });

      if (!semester) {
        throw new NotFoundException('Không tìm thấy kì học');
      }
    }

    // Kiểm tra khoa tồn tại nếu có
    if (createCourseDto.facultyDepartmentId) {
      const facultyDepartment = await this.facultyDepartmentRepository.existsBy({
        id: createCourseDto.facultyDepartmentId,
        isFaculty: true,
      });

      if (!facultyDepartment) {
        throw new NotFoundException('Không tìm thấy khoa');
      }
    }

    // Kiểm tra bộ môn tồn tại nếu có
    if (createCourseDto.subjectId) {
      const subject = await this.subjectRepository.findOne({
        where: { id: createCourseDto.subjectId },
      });

      if (!subject) {
        throw new NotFoundException({
          message: 'Không tìm thấy bộ môn',
        });
      }
    }

    // Lưu học phần
    const course = this.courseRepository.create(createCourseDto);
    return await this.courseRepository.save(course);
  }

  async findAll(queryDto: QueryCourseDto, permission: CurrentPermissionType, isAdmin: boolean) {
    const { search, facultyDepartmentId, subjectId, semesterId } = queryDto;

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
      order: {
        courseName: 'ASC',
      },
      relations: {
        facultyDepartment: true,
        subject: true,
        semester: true,
      },
      select: {
        id: true,
        courseCode: true,
        courseName: true,
        credits: true,
        description: true,
        facultyDepartment: {
          id: true,
          name: true,
          code: true,
        },
        subject: {
          id: true,
          name: true,
          code: true,
        },
        semester: {
          id: true,
          name: true,
        },
      },
    });
  }

  async update(id: string, dto: CourseDto, permission: CurrentPermissionType, isAdmin: boolean) {
    // ── 1. Fetch entity hiện tại ──────────────────────────────────────────
    const course = await this.courseRepository.findOne({
      where: { id },
    });

    if (!course) throw new NotFoundException('Không tìm thấy học phần');

    // ── 2. Permission check (gộp cả 2 case vào 1 chỗ) ────────────────────
    // Check trên entity hiện tại VÀ trên facultyDepartmentId mới (nếu có đổi)
    this.assertFacultyPermission(isAdmin, permission.scope, [
      course.facultyDepartmentId, // phải có quyền trên khoa hiện tại
      dto.facultyDepartmentId, // phải có quyền trên khoa mới nếu đổi
    ]);

    // ── 3. Validate FK — chỉ check khi thực sự thay đổi ──────────────────
    await Promise.all([
      this.assertFacultyDepartmentExists(dto.facultyDepartmentId, course.facultyDepartmentId),
      this.assertSubjectExists(dto.subjectId, course.subjectId),
      this.assertSemesterExists(dto.semesterId, course.semesterId),
    ]);

    // ── 4. merge + save ─────────────────────────────────────────────────
    const updated = this.courseRepository.merge(course, {
      courseCode: dto.courseCode,
      courseName: dto.courseName,
      credits: dto.credits,
      description: dto.description ?? '',
      semesterId: dto.semesterId ?? null,
      subjectId: dto.subjectId ?? null,
      facultyDepartmentId: dto.facultyDepartmentId,
    });

    return await this.courseRepository.save(updated);
  }

  async hardRemove(id: string, permission: CurrentPermissionType, isAdmin: boolean) {
    const course = await this.courseRepository.findOne({
      where: {
        id,
        facultyDepartmentId: resolveFacultyScope(isAdmin, permission.scope),
      },
    });

    if (!course) {
      throw new NotFoundException('Không tìm thấy học phần');
    }

    await this.courseRepository.delete(id);

    return { id };
  }

  /**
   * Check tất cả facultyDepartmentId liên quan đều nằm trong scope.
   * Bỏ qua các giá trị null/undefined (không đổi hoặc không bắt buộc).
   */
  private assertFacultyPermission(isAdmin: boolean, scope: string[], facultyIds: (string | null | undefined)[]): void {
    if (isAdmin) return;

    const hasViolation = facultyIds
      .filter(Boolean) // bỏ null/undefined
      .some((id) => !scope.includes(id!));

    if (hasViolation) {
      throw new ForbiddenException('Bạn không có quyền thực hiện hành động này');
    }
  }

  /** Chỉ query DB khi facultyDepartmentId thực sự thay đổi */
  private async assertFacultyDepartmentExists(newId?: string | null, currentId?: string | null): Promise<void> {
    if (!newId || newId === currentId) return;

    const exists = await this.facultyDepartmentRepository.existsBy({
      id: newId,
      isFaculty: true,
    });

    if (!exists) throw new NotFoundException('Không tìm thấy khoa');
  }

  /** Chỉ query DB khi subjectId thực sự thay đổi */
  private async assertSubjectExists(newId?: string | null, currentId?: string | null): Promise<void> {
    if (!newId || newId === currentId) return;

    const exists = await this.subjectRepository.existsBy({ id: newId });

    if (!exists) throw new NotFoundException('Không tìm thấy bộ môn');
  }

  /** Chỉ query DB khi semesterId thực sự thay đổi */
  private async assertSemesterExists(newId?: string | null, currentId?: string | null): Promise<void> {
    if (!newId || newId === currentId) return;

    const exists = await this.semesterRepository.existsBy({ id: newId });

    if (!exists) throw new NotFoundException('Không tìm thấy học kỳ');
  }
}
