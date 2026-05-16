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
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { buildSearchWhere } from 'src/shared/utils/build-search-where';
import { paginate } from 'src/shared/utils/paginate';
import { FindOptionsWhere, ILike, In, QueryFailedError, Repository } from 'typeorm';
import { FacultyDepartmentDto, QueryFacultyDepartmentDto, UpdateFacultyDepartmentDto } from './faculty-department.dto';

@Injectable()
export class FacultyDepartmentService {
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

    try {
      const facultyDepartment = this.facultyDepartmentRepository.create(
        this.toEntityPayload(createFacultyDepartmentDto),
      );
      return await this.facultyDepartmentRepository.save(facultyDepartment);
    } catch (error) {
      this.handlePersistenceError(error);
    }
  }

  async findAll(queryDto: QueryFacultyDepartmentDto) {
    const { search, isFaculty } = queryDto;
    const baseWhere: FindOptionsWhere<FacultyDepartmentEntity> = {};
    if (isFaculty !== undefined) {
      baseWhere.isFaculty = isFaculty;
    }

    return paginate(this.facultyDepartmentRepository, queryDto, {
      where: buildSearchWhere(
        baseWhere,
        search
          ? [
              { field: 'name', condition: ILike(`%${search}%`) },
              { field: 'code', condition: ILike(`%${search}%`) },
              { field: 'symbol', condition: ILike(`%${search}%`) },
            ]
          : [],
      ),
      select: { id: true, code: true, name: true, symbol: true, description: true, isFaculty: true },
      order: { createdAt: 'DESC' },
    });
  }

  async update(body: UpdateFacultyDepartmentDto, permission: CurrentPermissionType, isAdmin: boolean) {
    const ids = body.data.map((item) => item.id);
    this.validateUniqueValues(ids, 'Danh sách khoa/phòng ban không được trùng ID');
    this.validateUniqueValues(
      body.data.map((item) => item.code.toLowerCase()),
      'Mã khoa/phòng ban trong danh sách cập nhật không được trùng lặp',
    );

    if (!isAdmin && ids.some((id) => !permission.scope.includes(id))) {
      throw new ForbiddenException('Bạn không có quyền thực hiện hành động này');
    }

    const facultyDepartments = await this.facultyDepartmentRepository.find({
      where: { id: In(ids) },
      select: { id: true, code: true, name: true, symbol: true, description: true, isFaculty: true },
    });

    if (facultyDepartments.length !== ids.length) {
      const foundIds = new Set(facultyDepartments.map((facultyDepartment) => facultyDepartment.id));
      const missingIds = ids.filter((id) => !foundIds.has(id));
      throw new NotFoundException(`Một hoặc nhiều khoa/phòng ban không tồn tại: ${missingIds.join(', ')}`);
    }

    await this.ensureFacultyToDepartmentIsAllowed(facultyDepartments, body.data);

    const facultyDepartmentMap = new Map(
      facultyDepartments.map((facultyDepartment) => [facultyDepartment.id, facultyDepartment]),
    );
    const updatedFacultyDepartments = body.data.map((item) =>
      this.facultyDepartmentRepository.merge(facultyDepartmentMap.get(item.id)!, this.toEntityPayload(item)),
    );

    try {
      await this.facultyDepartmentRepository.manager.transaction(async (manager) => {
        await manager.save(FacultyDepartmentEntity, updatedFacultyDepartments);
      });
    } catch (error) {
      this.handlePersistenceError(error);
    }

    return this.facultyDepartmentRepository.find({
      where: { id: In(ids) },
      select: { id: true, code: true, name: true, symbol: true, description: true, isFaculty: true },
      order: { createdAt: 'DESC' },
    });
  }

  async remove(ids: string[], permission: CurrentPermissionType, isAdmin: boolean) {
    this.validateUniqueValues(ids, 'Danh sách ID không được trùng lặp');

    if (!isAdmin && ids.some((id) => !permission.scope.includes(id))) {
      throw new ForbiddenException('Bạn không có quyền thực hiện hành động này');
    }

    const existingFacultyDepartments = await this.facultyDepartmentRepository.find({
      where: { id: In(ids) },
      select: { id: true },
    });

    if (existingFacultyDepartments.length !== ids.length) {
      const existingIds = new Set(existingFacultyDepartments.map((facultyDepartment) => facultyDepartment.id));
      const missingIds = ids.filter((id) => !existingIds.has(id));
      throw new NotFoundException(`Một hoặc nhiều khoa/phòng ban không tồn tại: ${missingIds.join(', ')}`);
    }

    const subjectsUsingDepartments = await this.subjectRepository.exists({
      where: { facultyDepartmentId: In(ids) },
    });
    if (subjectsUsingDepartments) {
      throw new ConflictException('Không thể xóa khoa/phòng ban đang có bộ môn trực thuộc');
    }

    const result = await this.facultyDepartmentRepository.delete({ id: In(ids) });
    if ((result.affected ?? 0) === 0) {
      throw new NotFoundException('Không tìm thấy khoa/phòng ban');
    }

    return ids;
  }

  private toEntityPayload(dto: FacultyDepartmentDto) {
    return {
      code: dto.code,
      name: dto.name,
      symbol: dto.symbol ?? '',
      description: dto.description ?? '',
      isFaculty: dto.isFaculty,
    };
  }

  private async ensureFacultyToDepartmentIsAllowed(
    currentItems: FacultyDepartmentEntity[],
    incomingItems: UpdateFacultyDepartmentDto['data'],
  ) {
    const currentMap = new Map(currentItems.map((item) => [item.id, item]));
    const changedFacultyIds = incomingItems
      .filter((item) => currentMap.get(item.id)?.isFaculty && !item.isFaculty)
      .map((item) => item.id);

    if (!changedFacultyIds.length) return;

    const hasSubjects = await this.subjectRepository.exists({
      where: { facultyDepartmentId: In(changedFacultyIds) },
    });
    if (hasSubjects) {
      throw new ForbiddenException('Không thể cập nhật khoa thành phòng ban vì đang có bộ môn thuộc về khoa này');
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
        throw new ConflictException('Mã khoa/phòng ban đã tồn tại');
      }
      if (driverError?.code === '23503') {
        throw new ConflictException('Khoa/phòng ban đang được liên kết với dữ liệu khác');
      }
    }

    throw error;
  }
}
