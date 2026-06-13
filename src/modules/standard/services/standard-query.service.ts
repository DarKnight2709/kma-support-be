import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { StandardEntity } from 'src/database/entities/standard.entity';
import {
  approvalWorkflowInstanceSelection,
  courseSelection,
  educationalSystemSelection,
  facultyDepartmentSelection,
  semesterSelection,
  teachingAssignmentSelection,
} from 'src/shared/constants/relation-selection';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { StandardType } from 'src/shared/enums/standard-type';
import { extractSemesterIds } from 'src/shared/utils/extractSemesterIds';
import { paginate } from 'src/shared/utils/paginate';
import { DataSource, FindOptionsWhere, ILike, In, LessThanOrEqual, MoreThanOrEqual, Repository } from 'typeorm';
import { FindOptionsSelect } from 'typeorm/find-options/FindOptionsSelect';
import { StandardInfoLecturersQueryDto, StandardQueryDto } from '../standard.dto';

@Injectable()
export class StandardQueryService {
  constructor(
    @InjectRepository(StandardEntity)
    private readonly standardRepository: Repository<StandardEntity>,
    private readonly dataSource: DataSource,
  ) {}

  async findAll(
    query: StandardQueryDto,
    whereConditions: FindOptionsWhere<StandardEntity> | null = null,
    type: StandardType,
  ) {
    const { semesterIds } = query.semesterId
      ? await extractSemesterIds(query.semesterId, this.dataSource)
      : { semesterIds: [] };

    const finalWhereConditions: FindOptionsWhere<StandardEntity> = whereConditions
      ? whereConditions
      : {
          className: query.className ? ILike(`%${query.className}%`) : undefined,
          lecturerName: query.lecturerName ? ILike(`%${query.lecturerName}%`) : undefined,
          semesterId: query.semesterId ? In(semesterIds) : undefined,
          facultyDepartmentId: query.facultyDepartmentId || undefined,
          educationalSystemId: query.educationalSystemId || undefined,
          isOfficial: query.isOfficial,
          startDate: query.startDate ? MoreThanOrEqual(new Date(query.startDate)) : undefined,
          endDate: query.endDate ? LessThanOrEqual(new Date(query.endDate)) : undefined,
          type,
        };

    return await paginate(this.standardRepository, query, {
      where: finalWhereConditions,
      relations: {
        approvalWorkflowInstance: true,
        teachingAssignments: {
          lecturer: true,
          visitingLecturer: {
            approvalWorkflowInstance: true,
          },
        },
        facultyDepartment: true,
        semester: {
          academicYear: true,
        },
        educationalSystem: true,
        course: true,
      },
      select: this.getSelectionFields(),
      order: {
        className: 'ASC',
      },
    });
  }

  async findAllWithPermission(
    query: StandardInfoLecturersQueryDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
    type: StandardType = StandardType.Standard,
  ) {
    if (query.facultyDepartmentId && !isAdmin && !permission.scope.includes(query.facultyDepartmentId)) {
      throw new ForbiddenException('Bạn không có quyền thực hiện hành động này');
    }

    const { semesterIds } = query.semesterId
      ? await extractSemesterIds(query.semesterId, this.dataSource)
      : { semesterIds: [] };

    const whereConditions: FindOptionsWhere<StandardEntity> = {
      className: query.className ? ILike(`%${query.className}%`) : undefined,
      lecturerName: query.lecturerName ? ILike(`%${query.lecturerName}%`) : undefined,
      semesterId: query.semesterId ? In(semesterIds) : undefined,
      facultyDepartmentId: !isAdmin ? In(permission.scope) : undefined,
      educationalSystemId: query.educationalSystemId || undefined,
      isOfficial: true,
      startDate: query.startDate ? MoreThanOrEqual(new Date(query.startDate)) : undefined,
      endDate: query.endDate ? LessThanOrEqual(new Date(query.endDate)) : undefined,
      type,
    };

    if (query.facultyDepartmentId) {
      whereConditions.facultyDepartmentId = query.facultyDepartmentId
        ? query.facultyDepartmentId
        : isAdmin
          ? undefined
          : In(permission.scope);
    }

    return await this.findAll(query, whereConditions, type);
  }

  async findOne(id: string, type: StandardType): Promise<StandardEntity> {
    const standard = await this.standardRepository.findOne({
      where: { id, type },
      relations: {
        approvalWorkflowInstance: true,
        teachingAssignments: {
          lecturer: true,
          visitingLecturer: true,
        },
        facultyDepartment: true,
        semester: {
          academicYear: true,
        },
        educationalSystem: true,
      },
      select: this.getSelectionFields(),
    });

    if (!standard) {
      throw new NotFoundException('Không tìm thấy quy chuẩn');
    }

    return standard;
  }

  private getSelectionFields(): FindOptionsSelect<StandardEntity> {
    return {
      id: true,
      approvalWorkflowInstance: approvalWorkflowInstanceSelection,
      className: true,
      studentCount: true,
      classType: true,
      crowdClassCoefficient: true,
      actualHours: true,
      standardHours: true,
      overtimeCoefficient: true,
      isOutsideOfficeHours: true,
      startDate: true,
      endDate: true,
      lecturerName: true,
      isOfficial: true,
      type: true,
      notes: true,
      teachingAssignments: teachingAssignmentSelection,
      semesterId: true,
      semester: semesterSelection,
      educationalSystemId: true,
      educationalSystem: educationalSystemSelection,
      facultyDepartmentId: true,
      facultyDepartment: facultyDepartmentSelection,
      courseId: true,
      course: courseSelection,
    };
  }
}
