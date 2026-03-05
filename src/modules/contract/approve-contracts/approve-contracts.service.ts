import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ContractToApproveDto } from 'src/modules/visiting-lecturer/visiting-lecturer.dto';
import { VisitingLecturerQueryService } from 'src/shared/queries/visiting-lecturer-query';
import { DataSource } from 'typeorm';
import { BatchApproveDto } from '../contract.dto';
import { StandardEntity } from '../../../database/entities/standard.entity';
import { ApprovalStatus } from '../../../shared/enums/approval-status';
import { extractSemesterIds } from '../../../shared/utils/extractSemesterIds';

@Injectable()
export class ApproveContractsService {
  constructor(private readonly dataSource: DataSource) {}

  async batchApproveContracts(batchApproveDto: BatchApproveDto, queryDto: ContractToApproveDto) {
    const { items } = batchApproveDto;
    const { academicYearId, semesterId } = queryDto;

    const { semesterIds } = await extractSemesterIds(semesterId, this.dataSource);

    if (!items?.length) {
      throw new BadRequestException('Danh sách duyệt không được để trống');
    }

    const visitingLecturerService = new VisitingLecturerQueryService(this.dataSource);

    await this.dataSource.transaction(async (manager) => {
      for (const item of items) {
        const { data: lecturerData } = await visitingLecturerService.queryWithStandards(
          {
            visitingLecturerId: item.visitingLecturerId,
            academicYearId,
            educationalSystemId: item.educationalSystemId,
            semesterId: semesterIds,
            isStandardPublished: true,
          },
          { includeDetail: true, onlyTrainingApproved: true },
        );

        const lecturer = lecturerData[0];
        if (!lecturer) {
          throw new NotFoundException(`Không tìm thấy dữ liệu giảng viên`);
        }

        const standardIds = [
          ...(lecturer.firstVisitingStandards ?? []),
          ...(lecturer.secondVisitingStandards ?? []),
        ].map((s) => s.id);

        if (standardIds.length === 0) {
          throw new NotFoundException(`Không tìm thấy quy chuẩn nào cho giảng viên: ${lecturer.fullName}`);
        }

        await manager
          .createQueryBuilder()
          .update(StandardEntity)
          .set({
            approval: item.isApproved ? 3 : 1,
            approvalStatus: item.isApproved ? ApprovalStatus.APPROVED : ApprovalStatus.REJECTED,
            updatedAt: new Date(),
          })
          .whereInIds(standardIds)
          .execute();
      }
    });
  }
}
