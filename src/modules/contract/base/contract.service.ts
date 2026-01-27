import { BadRequestException, ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { VisitingLecturerQueryBuilder } from 'src/shared/builder-pattern/VisitingLecturerQueryBuilder';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { DataSource } from 'typeorm';
import { ContractToApproveDto, ExpectedContractDto } from '../../visiting-lecturer/visiting-lecturer.dto';

@Injectable()
export class ContractService {
  private readonly logger = new Logger(ContractService.name);

  constructor(private readonly dataSource: DataSource) {}

  async getContractToApproveRefactored(
    queryDto: ContractToApproveDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    if (queryDto.facultyDepartmentId && !isAdmin && !permission.scope.includes(queryDto.facultyDepartmentId)) {
      throw new ForbiddenException('Bạn không có quyền thực hiện hành động này');
    }
    try {
      const { page, limit, search, ...filters } = queryDto;
      const skip = (page - 1) * limit;

      const newQueryBuilder = new VisitingLecturerQueryBuilder(this.dataSource, {
        ...filters,
        facultyDepartmentId: filters.facultyDepartmentId
          ? filters.facultyDepartmentId
          : !isAdmin
            ? permission.scope
            : undefined,
      });

      const builder = newQueryBuilder
        .withStandardsGroupByEducationalSystem()
        .withTotalStandardHoursInYear()
        .withMinOneStandard()
        .withTotalStandardHours()
        .withAllTrainingApprovedStandards()
        .build();

      const [totalLecturers, paginatedResults] = await Promise.all([
        builder.clone().getCount(),
        builder.offset(skip).limit(limit).getRawMany(),
      ]);

      return {
        data: paginatedResults,
        meta: {
          total: totalLecturers,
          page,
          limit,
          totalPages: Math.ceil(totalLecturers / limit),
          totalStandardHoursAllLecturers: 0,
        },
      };
    } catch (error) {
      this.logger.error('Lỗi khi lấy danh sách hợp đồng cần duyệt', error);
      throw new BadRequestException('Lỗi không xác định khi lấy danh sách hợp đồng cần duyệt');
    }
  }

  async getExpectedContractRefactored(
    queryDto: ExpectedContractDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    if (queryDto.facultyDepartmentId && !isAdmin && !permission.scope.includes(queryDto.facultyDepartmentId)) {
      throw new ForbiddenException('Bạn không có quyền thực hiện hành động này');
    }
    try {
      const { page, limit, search, ...filters } = queryDto;
      const skip = (page - 1) * limit;

      const newQueryBuilder = new VisitingLecturerQueryBuilder(this.dataSource, {
        ...filters,
        facultyDepartmentId: filters.facultyDepartmentId
          ? filters.facultyDepartmentId
          : !isAdmin
            ? permission.scope
            : undefined,
      });

      const builder = newQueryBuilder
        .selectDetailLecturer()
        .withTotalStandardHoursInYear()
        .withStartEndDate()
        .withTotalStandardHours()
        .withMinOneStandard()
        .build();

      const [totalLecturers, paginatedResults] = await Promise.all([
        builder.clone().getCount(),
        builder.offset(skip).limit(limit).getRawMany(),
      ]);

      return {
        data: paginatedResults,
        meta: {
          total: totalLecturers,
          page,
          limit,
          totalPages: Math.ceil(totalLecturers / limit),
        },
      };
    } catch (error) {
      this.logger.error('Lỗi khi lấy danh sách hợp đồng đồ án dự kiến', error);
      throw new BadRequestException('Lỗi không xác định khi lấy danh sách hợp đồng đồ án dự kiến');
    }
  }
}
