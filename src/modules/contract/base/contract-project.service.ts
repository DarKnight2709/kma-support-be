import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ExpectedProjectContractDto, ProjectContractToApproveDto } from 'src/modules/project/project.dto';
import { VisitingLecturerQueryBuilder } from 'src/shared/builder-pattern/VisitingLecturerQueryBuilder';
import { DataSource } from 'typeorm';

@Injectable()
export class ContractProjectService {
  private readonly logger = new Logger(ContractProjectService.name);
  constructor(private readonly dataSource: DataSource) {}

  async getExpectedProjectContract(queryDto: ExpectedProjectContractDto) {
    try {
      const { page, limit, search, ...filters } = queryDto;
      const skip = (page - 1) * limit;

      const newQueryBuilder = new VisitingLecturerQueryBuilder(this.dataSource, filters);

      const builder = newQueryBuilder
        .selectDetailLecturer()
        .withMinOneProject()
        .withProjectStartEndDate()
        .withTotalProjectHours()
        .withTotalStandardHoursInYear()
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

  async getProjectContractToApprove(queryDto: ProjectContractToApproveDto) {
    try {
      const { page, limit, search, ...filters } = queryDto;
      const skip = (page - 1) * limit;

      const newQueryBuilder = new VisitingLecturerQueryBuilder(this.dataSource, {
        ...filters,
        isPublished: true,
      });

      const builder = newQueryBuilder
        .withMinOneProject()
        .withTotalProjectHours()
        .withTotalStandardHoursInYear()
        .withProjectsGroupByEducationalSystem()
        .withAllTrainingApprovedProjects()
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
      this.logger.error('Lỗi khi lấy danh sách hợp đồng đồ án cần phê duyệt', error);
      throw new BadRequestException('Lỗi không xác định khi lấy danh sách hợp đồng đồ án cần phê duyệt');
    }
  }
}
