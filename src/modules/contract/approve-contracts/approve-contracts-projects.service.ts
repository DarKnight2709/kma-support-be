import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ProjectEntity } from 'src/database/entities/project.entity';
import { ProjectContractToApproveDto } from 'src/modules/project/project.dto';
import { ApprovalStatus } from 'src/shared/enums/approval-status';
import { VisitingLecturerQueryService } from 'src/shared/queries/visiting-lecturer-query';
import { DataSource } from 'typeorm';
import { BatchApproveProjectDto } from '../contract.dto';
import { ApprovalWorkflowService } from 'src/shared/services/approval-workflow.service';
import { ApprovalResourceType, ApprovalStepCode } from 'src/shared/approval/approval-workflow.types';

@Injectable()
export class ApproveContractsProjectsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly approvalWorkflowService: ApprovalWorkflowService,
  ) {}

  async batchApproveContracts(batchApproveDto: BatchApproveProjectDto, queryDto: ProjectContractToApproveDto) {
    const { items } = batchApproveDto;
    const { academicYearId, projectBatchId } = queryDto;

    if (!items?.length) {
      throw new BadRequestException('Danh sách duyệt không được để trống');
    }

    const visitingLecturerService = new VisitingLecturerQueryService(this.dataSource);

    await this.dataSource.transaction(async (manager) => {
      for (const item of items) {
        const { data: lecturerData } = await visitingLecturerService.queryWithProjects(
          {
            visitingLecturerId: item.visitingLecturerId,
            academicYearId,
            educationalSystemId: item.educationalSystemId,
            projectBatchId,
            isProjectPublished: true,
          },
          { includeDetail: true, onlyTrainingApproved: true },
        );

        const lecturer = lecturerData[0];
        if (!lecturer) {
          throw new NotFoundException(`Không tìm thấy dữ liệu giảng viên: ${item.visitingLecturerId}`);
        }

        const projectIds = [...(lecturer.firstVisitingProjects ?? []), ...(lecturer.secondVisitingProjects ?? [])].map(
          (p) => p.id,
        );

        if (projectIds.length === 0) {
          throw new NotFoundException(`Không tìm thấy đồ án nào cho giảng viên: ${lecturer.fullName}`);
        }

        await this.approvalWorkflowService.batchTransition(manager, {
          resourceType: ApprovalResourceType.Project,
          stepCode: ApprovalStepCode.Office,
          items: projectIds.map((id) => ({ id, isApprove: item.isApproved })),
          entityTarget: ProjectEntity,
          emptyMessage: `Không tìm thấy đồ án nào cho giảng viên: ${lecturer.fullName}`,
          invalidMessage: `Một số đồ án không hợp lệ hoặc chưa qua cấp đào tạo: ${lecturer.fullName}`,
        });
      }
    });
  }
}
