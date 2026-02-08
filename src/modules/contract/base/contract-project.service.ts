import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ExpectedProjectContractDto, ProjectContractToApproveDto } from 'src/modules/project/project.dto';
import { VisitingLecturerQueryService } from 'src/shared/queries/visiting-lecturer-query';
import { DataSource } from 'typeorm';

@Injectable()
export class ContractProjectService {
  private readonly logger = new Logger(ContractProjectService.name);
  constructor(private readonly dataSource: DataSource) {}

  async getExpectedProjectContract(queryDto: ExpectedProjectContractDto) {
    try {
      const { page, limit, search, ...filters } = queryDto;

      const service = new VisitingLecturerQueryService(this.dataSource);
      const { data: paginatedResults, total: totalLecturers } = await service.queryWithProjects(filters, {
        includeDetailFields: true,
        includeStartEndDate: true,
        includeTotalHoursInYear: true,
      });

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

  async getProjectContractToApprove(queryDto: ProjectContractToApproveDto) {
    try {
      const { page, limit, search, ...filters } = queryDto;

      const service = new VisitingLecturerQueryService(this.dataSource);
      const { data: paginatedResults, total: totalLecturers } = await service.queryWithProjects(
        { ...filters, isPublished: true },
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
          totalPages: Math.ceil(totalLecturers / limit),
        },
      };
    } catch (error) {
      this.logger.error('Lỗi khi lấy danh sách hợp đồng đồ án cần phê duyệt', error);
      throw new BadRequestException('Lỗi không xác định khi lấy danh sách hợp đồng đồ án cần phê duyệt');
    }
  }
}
