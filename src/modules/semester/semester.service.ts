import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { SemesterEntity } from 'src/database/entities/semester.entity';
import merge from 'src/shared/utils/merge';
import { DataSource, ILike, QueryFailedError, TreeRepository } from 'typeorm';
import { SemesterDto, SemesterQueryDto } from './semester.dto';

@Injectable()
export class SemesterService {
  private readonly logger = new Logger(SemesterService.name);
  private readonly semesterRepository: TreeRepository<SemesterEntity>;

  constructor(private readonly dataSource: DataSource) {
    this.semesterRepository = this.dataSource.getTreeRepository(SemesterEntity);
  }

  async create(createSemesterDto: SemesterDto) {
    try {
      const semester = this.semesterRepository.create(createSemesterDto);
      await this.validateAndAssignParent(semester, createSemesterDto.parentId ?? null);
      return await this.semesterRepository.save(semester);
    } catch (error) {
      this.logger.error('Lỗi tạo kì học', error);
      if (error instanceof QueryFailedError) {
        throw new ConflictException('Kì học đã tồn tại');
      }
      throw new BadRequestException('Không thể tạo kì học');
    }
  }

  async findAll(queryDto: SemesterQueryDto) {
    try {
      const { page, limit, search, level } = queryDto;
      const skip = (page - 1) * limit;

      const [data, total] = await this.semesterRepository.findAndCount({
        where: {
          name: search ? ILike(`%${search}%`) : undefined,
          level: level ?? undefined,
        },
        relations: {
          parent: true,
        },
        skip,
        take: limit,
        order: {
          name: 'ASC',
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
      this.logger.error('Lỗi lấy danh sách kì học', error);
      throw new BadRequestException('Không thể lấy danh sách kì học');
    }
  }

  async update(id: string, updateSemesterDto: SemesterDto) {
    const semester = await this.semesterRepository.findOne({
      where: {
        id,
      },
      relations: {
        children: true,
      },
    });

    if (!semester) {
      throw new NotFoundException('Không tìm thấy kì học');
    }

    const updatedSemester = merge(semester, updateSemesterDto, ['name', 'parentId'], {
      defaults: {
        parentId: null,
      },
    });
    await this.validateAndAssignParent(updatedSemester, updateSemesterDto.parentId ?? updatedSemester.parentId ?? null);

    try {
      return await this.semesterRepository.save(updatedSemester);
    } catch (error) {
      this.logger.error('Lỗi cập nhật kì học', error);
      if (error instanceof QueryFailedError) {
        throw new ConflictException('Tên kì học đã tồn tại');
      }
      throw new BadRequestException('Không thể cập nhật kì học');
    }
  }

  async hardRemove(id: string) {
    const semester = await this.semesterRepository.findOne({
      where: {
        id,
      },
    });

    if (!semester) {
      throw new NotFoundException('Không tìm thấy kì học');
    }

    try {
      await this.semesterRepository.remove(semester);
      return { id };
    } catch (error) {
      this.logger.error('Lỗi xóa vĩnh viễn kì học', error);
      throw new BadRequestException('Không thể xóa kì học này, có thể đang được sử dụng');
    }
  }

  private async validateAndAssignParent(semester: SemesterEntity, parentId?: string | null) {
    if (!parentId) {
      semester.parent = null;
      semester.level = 0;
      return;
    }

    const parent = await this.semesterRepository.findOne({
      where: { id: parentId },
      relations: {
        children: true,
      },
    });

    if (!parent) {
      throw new NotFoundException('Không tìm thấy kì học cha');
    }

    // Chỉ cho phép cây tối đa 2 cấp: level 0 (gốc) và level 1 (con trực tiếp), không cho phép có con
    if (parent.level !== 0 || (semester?.children || []).length > 0) {
      throw new BadRequestException('Chỉ cho phép kì học cha ở cấp 0 và không được có con');
    }

    semester.parent = parent;
    semester.level = parent.level + 1;
  }
}
