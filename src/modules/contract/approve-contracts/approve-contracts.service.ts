import { Injectable, Logger } from '@nestjs/common';
import { VisitingLecturerQueryBuilder } from 'src/shared/builder-pattern/VisitingLecturerQueryBuilder';
import { KyHoc } from 'src/shared/enums/semester.enum';
import { DataSource } from 'typeorm';
import { BatchApproveDto } from '../contract.dto';

@Injectable()
export class ApproveContractsService {
  private readonly logger = new Logger(ApproveContractsService.name);

  constructor(private readonly dataSource: DataSource) {}

  async batchApproveContracts(batchApproveDto: BatchApproveDto) {
    const { items } = batchApproveDto;

    const results = await Promise.all(
      items.map(async (item) => {
        try {
          // Create a new builder instance with filters matching QueryFilters interface
          const newQueryBuilder = new VisitingLecturerQueryBuilder(this.dataSource, {
            visitingLecturerId: item.visitingLecturerId,
            academicYearId: item.academicYearId,
            educationalSystemId: item.educationalSystemId,
            semester: item.semester as KyHoc,
            isPublished: true,
          });

          const query = newQueryBuilder.withMinOneStandard().withStandards().withAllTrainingApprovedStandards().build();
          const lecturerData = await query.getRawMany();

          // Check if no data found
          if (lecturerData.length === 0) {
            return {
              success: false,
              visitingLecturer: {
                id: item.visitingLecturerId,
                name: lecturerData[0].fullName,
              },
              reason: 'Không tìm thấy quy chuẩn nào',
            };
          }

          const standards = [
            ...(lecturerData[0].firstVisitingStandards || []),
            ...(lecturerData[0].secondVisitingStandards || []),
          ];
          const standardIds = standards.map((s) => s.id);
          if (standardIds.length === 0) {
            return {
              success: false,
              visitingLecturer: {
                id: item.visitingLecturerId,
                name: lecturerData[0].fullName,
              },
              reason: 'Không tìm thấy quy chuẩn nào',
            };
          }
          await this.dataSource.query(
            `
              UPDATE tbl_standards
              SET office_approved = $2, training_approved = $2, notes = $3, updated_at = NOW()
              WHERE id = ANY($1::uuid[])
            `,
            [standardIds, item.isApproved, item.notes],
          );
          return {
            success: true,
            visitingLecturer: {
              id: item.visitingLecturerId,
              name: lecturerData[0].fullName,
            },
            updatedRecords: standardIds.length,
          };
        } catch (error) {
          this.logger.error(`Error processing visitingLecturerId: ${item.visitingLecturerId}`, error);
          return {
            success: false,
            visitingLecturerId: item.visitingLecturerId,
            reason: 'Lỗi khi duyệt quy chuẩn',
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
