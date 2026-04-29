import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { SemesterEntity } from 'src/database/entities/semester.entity';
import merge from 'src/shared/utils/merge';
import { DataSource, ILike, Repository, TreeRepository } from 'typeorm';
import { SemesterDto, SemesterQueryDto } from './semester.dto';
import { paginate } from 'src/shared/utils/paginate';

@Injectable()
export class SemesterService {
  private readonly logger = new Logger(SemesterService.name);
  private readonly semesterRepository: TreeRepository<SemesterEntity>;

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(AcademicYearEntity)
    private readonly academicYearRepository: Repository<AcademicYearEntity>,
  ) {
    this.semesterRepository = this.dataSource.getTreeRepository(SemesterEntity);
  }

  async create(createSemesterDto: SemesterDto) {
    const semester = this.semesterRepository.create(createSemesterDto);
    await this.validateAndAssignParent(semester, createSemesterDto.parentId ?? null);
    await this.validateAcademicYearByLevel(semester);
    return await this.semesterRepository.save(semester);
  }

  async findAll(queryDto: SemesterQueryDto) {
    const { search, level, academicYearId } = queryDto;
    return paginate(this.semesterRepository, queryDto, {
      where: [
        {
          name: search ? ILike(`%${search}%`) : undefined,
          level: level ?? undefined,
          academicYearId: academicYearId || undefined,
        },
        {
          name: search ? ILike(`%${search}%`) : undefined,
          level: level ?? undefined,
          parent: {
            academicYearId: academicYearId || undefined,
          },
        },
      ],
      relations: {
        parent: {
          academicYear: true,
        },
        academicYear: true,
      },
      select: {
        id: true,
        name: true,
        level: true,
        parentId: true,
        academicYearId: true,
        status: true,
        parent: {
          id: true,
          name: true,
          status: true,
          academicYear: {
            id: true,
            yearCode: true,
            status: true,
          },
        },
        academicYear: {
          id: true,
          yearCode: true,
          status: true,
        },
      },
      order: {
        name: 'ASC',
      },
    });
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

    const updatedSemester = merge(semester, updateSemesterDto, ['name', 'parentId', 'academicYearId', 'status'], {
      defaults: {
        parentId: null,
        academicYearId: null,
      },
    });
    await this.validateAndAssignParent(updatedSemester, updateSemesterDto.parentId ?? updatedSemester.parentId ?? null);
    await this.validateAcademicYearByLevel(updatedSemester);

    return await this.semesterRepository.save(updatedSemester);
  }

  async hardRemove(id: string) {
    const semester = await this.semesterRepository.delete({ id });

    if (semester.affected === 0) {
      throw new NotFoundException('Không tìm thấy kì học');
    }

    return { id };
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

    if (parent.level !== 0 || (semester?.children || []).length > 0) {
      throw new BadRequestException('Chỉ cho phép kì học cha ở cấp 0 và không được có con');
    }

    semester.parent = parent;
    semester.level = parent.level + 1;
  }

  /**
   * Level 0: academicYearId bắt buộc
   * Level 1: academicYearId phải null (kế thừa từ cha)
   */
  private async validateAcademicYearByLevel(semester: SemesterEntity) {
    if (semester.level === 0) {
      if (!semester.academicYearId) {
        throw new BadRequestException('Kì học cấp 0 bắt buộc phải thuộc một năm học');
      }
      const academicYear = await this.academicYearRepository.findOne({
        where: { id: semester.academicYearId },
        select: { id: true },
      });
      if (!academicYear) {
        throw new NotFoundException('Năm học không tồn tại');
      }
    } else {
      semester.academicYearId = null;
    }
  }
}
