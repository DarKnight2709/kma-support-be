import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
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
import { FacultyDepartmentDto, QueryFacultyDepartmentDto } from './faculty-department.dto';
import { paginate } from 'src/shared/utils/paginate';
import { buildSearchWhere } from 'src/shared/utils/build-search-where';

@Injectable()
export class FacultyDepartmentService {
  private readonly logger = new Logger(FacultyDepartmentService.name);

  constructor(
    @InjectRepository(FacultyDepartmentEntity)
    private readonly facultyDepartmentRepository: Repository<FacultyDepartmentEntity>,
    @InjectRepository(SubjectEntity)
    private readonly subjectRepository: Repository<SubjectEntity>,
  ) {}

  async create(createFacultyDepartmentDto: FacultyDepartmentDto, isAdmin: boolean) {
    if (!isAdmin) {
      throw new ForbiddenException('Bạn không có quyền thực hiện hành động này');
    }

    const facultyDepartment = this.facultyDepartmentRepository.create(createFacultyDepartmentDto);

    return await this.facultyDepartmentRepository.save(facultyDepartment);
  }

  async findAll(queryDto: QueryFacultyDepartmentDto) {
    const { search, isFaculty } = queryDto;
    const whereConditions: FindOptionsWhere<FacultyDepartmentEntity> = {};

    if (isFaculty !== undefined) {
      whereConditions.isFaculty = isFaculty;
    }

    return paginate(this.facultyDepartmentRepository, queryDto, {
      where: buildSearchWhere(
        whereConditions,
        search
          ? [
              { field: 'name', condition: ILike(`%${search}%`) },
              { field: 'code', condition: ILike(`%${search}%`) },
            ]
          : [],
      ),
      order: {
        createdAt: 'DESC',
      },
    });
  }

  async update(
    id: string,
    updateFacultyDepartmentDto: FacultyDepartmentDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    if (id && !isAdmin && !permission.scope.includes(id)) {
      throw new ForbiddenException('Bạn không có quyền thực hiện hành động này');
    }

    if (updateFacultyDepartmentDto.symbol) {
      // Kiểm tra ký hiệu khoa/phòng ban đã tồn tại
      const existingFacultyDepartment = await this.facultyDepartmentRepository.findOne({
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
      throw new ForbiddenException(`Không thể cập nhật khoa thành phòng ban vì đang có bộ môn thuộc về khoa này`);
    }
  }
}
