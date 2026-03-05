import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { CourseEntity } from 'src/database/entities/course.entity';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { SubjectEntity } from 'src/database/entities/subject.entity';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { FindOptionsWhere, ILike, In, QueryFailedError, Repository } from 'typeorm';
import { CreateCourseDto, QueryCourseDto, UpdateCourseDto } from './course.dto';
import merge from '../../shared/utils/merge';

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
  ) {}

  async create(createCourseDto: CreateCourseDto, permission: CurrentPermissionType, isAdmin: boolean) {
    if (
      !isAdmin &&
      createCourseDto.facultyDepartmentId &&
      permission.scope.includes(createCourseDto.facultyDepartmentId)
    ) {
      throw new ForbiddenException('Không có quyền tạo học phần cho khoa này');
    }

    // Kiểm tra kì học tồn tại nếu có
    if (createCourseDto.semesterId) {
      const semester = await this.courseRepository.manager.findOne('SemesterEntity', {
        where: { id: createCourseDto.semesterId },
      });

      if (!semester) {
        throw new NotFoundException({
          message: 'Không tìm thấy kì học',
        });
      }
    }

    // Kiểm tra khoa tồn tại nếu có
    if (createCourseDto.facultyDepartmentId) {
      const facultyDepartment = await this.facultyDepartmentRepository.findOne({
        where: {
          id: createCourseDto.facultyDepartmentId,
          isFaculty: true,
        },
      });

      if (!facultyDepartment) {
        throw new NotFoundException({
          message: 'Không tìm thấy khoa',
        });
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
    try {
      const course = this.courseRepository.create(createCourseDto);

      return await this.courseRepository.save(course);
    } catch (error) {
      this.logger.error('Lỗi tạo học phần', error);
      if (error instanceof QueryFailedError) {
        throw new ConflictException({
          message: 'Học phần đã tồn tại',
        });
      }
      throw new BadRequestException({
        message: 'Không thể tạo học phần',
      });
    }
  }

  async findAll(queryDto: QueryCourseDto, permission: CurrentPermissionType, isAdmin: boolean) {
    const { page, limit, search, facultyDepartmentId, subjectId, semesterId } = queryDto;
    const skip = (page - 1) * limit;

    if (facultyDepartmentId && !isAdmin && !permission.scope.includes(facultyDepartmentId)) {
      throw new ForbiddenException('Bạn không có quyền thực hiện hành động này');
    }

    try {
      const whereConditions: FindOptionsWhere<CourseEntity> = {
        facultyDepartmentId: !isAdmin ? In(permission.scope) : undefined,
        subjectId: subjectId || undefined,
        semesterId: semesterId || undefined,
      };

      if (facultyDepartmentId) {
        whereConditions.facultyDepartmentId = facultyDepartmentId;
      }

      const [data, total] = await this.courseRepository.findAndCount({
        where: [
          {
            ...whereConditions,
            courseCode: search ? ILike(`%${search}%`) : undefined,
          },
          {
            ...whereConditions,
            courseName: search ? ILike(`%${search}%`) : undefined,
          },
        ].filter((condition) => {
          if (!search) {
            const { courseCode, courseName, ...rest } = condition;
            return Object.keys(rest).length > 0 ? rest : {};
          }
          return condition;
        }),
        relations: {
          facultyDepartment: true,
          subject: true,
        },
        skip,
        take: limit,
        order: {
          courseName: 'ASC',
        },
      });

      return {
        data,
        meta: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      };
    } catch (error) {
      this.logger.error('Lỗi lấy danh sách học phần', error);
      throw new BadRequestException({
        message: 'Không thể lấy danh sách học phần',
      });
    }
  }

  async update(id: string, updateCourseDto: UpdateCourseDto, permission: CurrentPermissionType, isAdmin: boolean) {
    if (
      !isAdmin &&
      updateCourseDto.facultyDepartmentId &&
      !permission.scope.includes(updateCourseDto.facultyDepartmentId)
    ) {
      throw new ForbiddenException('Bạn không có quyền thực hiện hành động này');
    }
    const course = await this.courseRepository.findOne({
      where: { id },
      select: {
        id: true,
        facultyDepartmentId: true,
        subjectId: true,
      },
    });

    if (!course) {
      throw new NotFoundException({
        message: 'Không tìm thấy học phần',
      });
    }

    if (!isAdmin && (!course.facultyDepartmentId || !permission.scope.includes(course.facultyDepartmentId))) {
      throw new ForbiddenException('Bạn không có quyền thực hiện hành động này');
    }
    // Kiểm tra khoa tồn tại nếu có cập nhật
    if (updateCourseDto.facultyDepartmentId && updateCourseDto.facultyDepartmentId !== course?.facultyDepartmentId) {
      const facultyDepartment = await this.facultyDepartmentRepository.findOne({
        where: {
          id: updateCourseDto.facultyDepartmentId,
          isFaculty: true,
        },
      });

      if (!facultyDepartment) {
        throw new NotFoundException({
          statusCode: HttpStatus.NOT_FOUND,
          message: 'Không tìm thấy khoa',
        });
      }
    }

    // Kiểm tra bộ môn tồn tại nếu có cập nhật
    if (updateCourseDto.subjectId && updateCourseDto.subjectId !== course?.subjectId) {
      const subject = await this.subjectRepository.findOne({
        where: { id: updateCourseDto.subjectId },
      });

      if (!subject) {
        throw new NotFoundException({
          statusCode: HttpStatus.NOT_FOUND,
          message: 'Không tìm thấy bộ môn',
        });
      }
    }
    try {
      const updatedCourse = merge(
        course,
        updateCourseDto,
        ['courseCode', 'courseName', 'credits', 'description', 'semester', 'subjectId', 'facultyDepartmentId'],
        {
          defaults: {
            description: '',
            facultyDepartmentId: null,
            subjectId: null,
          },
        },
      );

      return await this.courseRepository.save(updatedCourse);
    } catch (error) {
      this.logger.error('Lỗi cập nhật học phần', error);
      if (error instanceof QueryFailedError) {
        throw new ConflictException({
          message: 'Mã học phần đã tồn tại',
        });
      }
      throw new BadRequestException({
        message: 'Không thể cập nhật học phần',
      });
    }
  }

  async hardRemove(id: string, permission: CurrentPermissionType, isAdmin: boolean) {
    const course = await this.courseRepository.findOne({
      where: {
        id,
      },
      relations: {
        facultyDepartment: true,
        subject: true,
      },
    });

    if (!course) {
      throw new NotFoundException({
        message: 'Không tìm thấy học phần',
      });
    }

    if (!isAdmin && (!course.facultyDepartmentId || !permission.scope.includes(course.facultyDepartmentId))) {
      throw new ForbiddenException('Bạn không có quyền thực hiện hành động này');
    }
    try {
      await this.courseRepository.remove(course);

      return { id };
    } catch (error) {
      this.logger.error('Lỗi xóa vĩnh viễn học phần', error);
      throw new BadRequestException({
        message: 'Không thể xóa vĩnh viễn học phần',
      });
    }
  }
}
