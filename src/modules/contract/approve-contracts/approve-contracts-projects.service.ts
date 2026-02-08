import { Injectable, Logger } from '@nestjs/common';
import { VisitingLecturerQueryService } from 'src/shared/queries/visiting-lecturer-query';
import { DataSource } from 'typeorm';
import { BatchApproveProjectDto } from '../contract.dto';

@Injectable()
export class ApproveContractsProjectsService {
  private readonly logger = new Logger(ApproveContractsProjectsService.name);

  constructor(private readonly dataSource: DataSource) {}

  async batchApproveContracts(batchApproveDto: BatchApproveProjectDto) {
    const { items } = batchApproveDto;
    const results = await Promise.all(
      items.map(async (item) => {
        try {
          const service = new VisitingLecturerQueryService(this.dataSource);
          const { data: lecturerData } = await service.queryWithProjects(
            {
              visitingLecturerId: item.visitingLecturerId,
              academicYearId: item.academicYearId,
              educationalSystemId: item.educationalSystemId,
              projectBatch: item.projectBatch,
              isPublished: true,
            },
            {
              includeDetail: true,
              onlyTrainingApproved: true,
            },
          );

          // Check if no data found
          if (lecturerData.length === 0) {
            return {
              success: false,
              reason: 'Không tìm thấy đồ án nào',
            };
          }

          // If we have data, use the raw SQL methods to check faculty approval and update
          const projects = [
            ...(lecturerData[0].firstVisitingProjects || []),
            ...(lecturerData[0].secondVisitingProjects || []),
          ];
          const projectIds = projects.map((s) => s.id);
          if (projectIds.length === 0) {
            return {
              success: false,
              reason: 'Không tìm thấy đồ án nào',
            };
          }
          await this.dataSource.query(
            `
                UPDATE tbl_projects
                SET office_approved = $2, training_approved = $2, notes = $3, updated_at = NOW()
                WHERE id = ANY($1::uuid[])
                `,
            [projectIds, item.isApproved, item.notes],
          );
          return {
            success: true,
            updatedRecords: projectIds.length,
          };
        } catch (error) {
          this.logger.error(`Error processing visitingLecturerId: ${item.visitingLecturerId}`, error);
          return {
            success: false,
            visitingLecturer: item.visitingLecturerId,
            reason: 'Lỗi khi duyệt đồ án',
          };
        }
      }),
    );

    // Aggregate results
    const successItems = results.filter((r) => r.success);
    const errorItems = results.filter((r) => !r.success);
    return {
      total: items.length,
      successCount: successItems.length,
      errorCount: errorItems.length,
      errors: errorItems.map((r) => ({
        visitingLecturer: r.visitingLecturer,
        reason: r.reason,
      })),
    };
  }
}
