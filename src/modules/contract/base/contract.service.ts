import { BadRequestException, ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { VisitingLecturerQueryService } from 'src/shared/queries/visiting-lecturer-query';
import { DataSource } from 'typeorm';
import { ContractToApproveDto, ExpectedContractDto } from '../../visiting-lecturer/visiting-lecturer.dto';
import { extractSemesterIds } from '../../../shared/utils/extractSemesterIds';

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
      const { page, limit, search, semesterId, ...filters } = queryDto;

      const { semesterIds } = await extractSemesterIds(semesterId, this.dataSource);
      const service = new VisitingLecturerQueryService(this.dataSource);
      const { data: paginatedResults, total: totalLecturers } = await service.queryWithStandards(
        {
          ...filters,
          semesterId: semesterIds,
          facultyDepartmentId: filters.facultyDepartmentId
            ? filters.facultyDepartmentId
            : !isAdmin
              ? permission.scope
              : undefined,
        },
        {
          groupBy: 'educationalSystem',
          includeTotalHoursInYear: true,
          onlyTrainingApproved: true,
        },
      );

      return {
        data: paginatedResults,
        meta: {
          total: totalLecturers,
          page,
          limit,
          totalPages: 1,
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
      const { page, limit, search, semesterId, ...filters } = queryDto;

      const { semesterIds } = await extractSemesterIds(semesterId, this.dataSource);

      const service = new VisitingLecturerQueryService(this.dataSource);
      const { data: paginatedResults, total: totalLecturers } = await service.queryWithStandards(
        {
          ...filters,
          semesterId: semesterIds,
          facultyDepartmentId: filters.facultyDepartmentId
            ? filters.facultyDepartmentId
            : !isAdmin
              ? permission.scope
              : undefined,
        },
        {
          includeDetailFields: true,
          includeTotalHoursInYear: true,
          includeStartEndDate: true,
        },
      );

      return {
        data: paginatedResults,
        meta: {
          total: totalLecturers,
          page,
          limit,
          totalPages: 1,
        },
      };
    } catch (error) {
      this.logger.error('Lỗi khi lấy danh sách hợp đồng đồ án dự kiến', error);
      throw new BadRequestException('Lỗi không xác định khi lấy danh sách hợp đồng đồ án dự kiến');
    }
  }
}
