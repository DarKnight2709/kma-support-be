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
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { SubjectEntity } from 'src/database/entities/subject.entity';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import merge from 'src/shared/utils/merge';
import { FindOptionsWhere, ILike, QueryFailedError, Repository } from 'typeorm';
import {
  CreateFacultyDepartmentDto,
  QueryFacultyDepartmentDto,
  UpdateFacultyDepartmentDto,
} from './faculty-department.dto';

@Injectable()
export class FacultyDepartmentService {
  private readonly logger = new Logger(FacultyDepartmentService.name);

  constructor(
    @InjectRepository(FacultyDepartmentEntity)
    private readonly facultyDepartmentRepository: Repository<FacultyDepartmentEntity>,
    @InjectRepository(SubjectEntity)
    private readonly subjectRepository: Repository<SubjectEntity>,
  ) {}

  async create(
    createFacultyDepartmentDto: CreateFacultyDepartmentDto,
    isAdmin: boolean,
  ) {
    if (!isAdmin) {
      throw new ForbiddenException(
        'Bạn không có quyền thực hiện hành động này',
      );
    }

    if (createFacultyDepartmentDto.symbol) {
      // Kiểm tra ký hiệu khoa/phòng ban đã tồn tại
      const existingFacultyDepartment =
        await this.facultyDepartmentRepository.findOne({
          where: { symbol: createFacultyDepartmentDto.symbol },
        });

      if (existingFacultyDepartment) {
        throw new BadRequestException('Ký hiệu khoa/phòng ban đã tồn tại');
      }
    }

    try {
      const facultyDepartment = this.facultyDepartmentRepository.create(
        createFacultyDepartmentDto,
      );

      return await this.facultyDepartmentRepository.save(facultyDepartment);
    } catch (error) {
      this.logger.error('Lỗi tạo khoa/phòng ban', error);
      if (error instanceof QueryFailedError) {
        throw new ConflictException({
          statusCode: HttpStatus.CONFLICT,
          message: 'Mã khoa/phòng ban đã tồn tại',
        });
      }
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Không thể tạo khoa/phòng ban',
      });
    }
  }

  async findAll(queryDto: QueryFacultyDepartmentDto) {
    try {
      const { page, limit, search, isFaculty } = queryDto;
      const skip = (page - 1) * limit;
      const whereConditions:
        | FindOptionsWhere<FacultyDepartmentEntity>
        | FindOptionsWhere<FacultyDepartmentEntity>[]
        | undefined = {};

      if (isFaculty !== undefined) {
        whereConditions.isFaculty = isFaculty;
      }

      const [data, total] = await this.facultyDepartmentRepository.findAndCount(
        {
          where: [
            { ...whereConditions, name: ILike(`%${search || ''}%`) },
            { ...whereConditions, code: ILike(`%${search || ''}%`) },
          ].filter((condition) => {
            if (!search) {
              const { name, code, ...rest } = condition;
              return Object.keys(rest).length > 0 ? rest : {};
            }
            return condition;
          }),
          skip,
          take: limit,
          order: {
            createdAt: 'DESC',
          },
        },
      );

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
      this.logger.error('Lỗi lấy danh sách khoa/phòng ban', error);
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Không thể lấy danh sách khoa/phòng ban',
      });
    }
  }

  async update(
    id: string,
    updateFacultyDepartmentDto: UpdateFacultyDepartmentDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    if (id && !isAdmin && !permission.scope.includes(id)) {
      throw new ForbiddenException(
        'Bạn không có quyền thực hiện hành động này',
      );
    }

    if (updateFacultyDepartmentDto.symbol) {
      // Kiểm tra ký hiệu khoa/phòng ban đã tồn tại
      const existingFacultyDepartment =
        await this.facultyDepartmentRepository.findOne({
          where: { symbol: updateFacultyDepartmentDto.symbol },
        });
      if (existingFacultyDepartment && existingFacultyDepartment.id !== id) {
        throw new BadRequestException('Ký hiệu khoa/phòng ban đã tồn tại');
      }
    }

    const facultyDepartment = await this.facultyDepartmentRepository.findOne({
      where: { id },
    });

    if (!facultyDepartment) {
      throw new NotFoundException('Không tìm thấy khoa/phòng ban');
    }

    // Kiểm tra nếu đang cập nhật từ khoa thành phòng ban
    if (!updateFacultyDepartmentDto.isFaculty && facultyDepartment.isFaculty) {
      // Kiểm tra xem có bộ môn nào đang thuộc khoa này không
      await this.checkSubjectRelationshipForUpdate(id);
    }

    try {
      const updatedFacultyDepartment = merge(
        facultyDepartment,
        updateFacultyDepartmentDto,
        ['name', 'code', 'symbol', 'description', 'isFaculty'],
        {
          defaults: {
            symbol: '',
            description: '',
          },
        },
      );

      await this.facultyDepartmentRepository.save(updatedFacultyDepartment);

      return updatedFacultyDepartment;
    } catch (error) {
      this.logger.error('Lỗi cập nhật khoa/phòng ban', error);
      if (error instanceof QueryFailedError) {
        throw new ConflictException('Mã khoa/phòng ban đã tồn tại');
      }
      throw new BadRequestException('Không thể cập nhật khoa/phòng ban');
    }
  }

  private async checkSubjectRelationshipForUpdate(facultyDepartmentId: string) {
    const subjectsUsingDepartment = await this.subjectRepository.exists({
      where: { facultyDepartmentId },
    });

    if (subjectsUsingDepartment) {
      throw new ForbiddenException(
        `Không thể cập nhật khoa thành phòng ban vì đang có bộ môn thuộc về khoa này`,
      );
    }
  }
}
