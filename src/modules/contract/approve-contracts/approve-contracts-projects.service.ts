import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ContractEntity, ContractType } from 'src/database/entities/contract.entity';
import { ProjectEntity } from 'src/database/entities/project.entity';
import { ProjectBatchEntity } from 'src/database/entities/project-batch.entity';
import { TeachingAssignmentsEntity } from 'src/database/entities/teaching-assignments.entity';
import { Brackets, DataSource, EntityManager } from 'typeorm';
import { BatchApproveProjectDto } from '../contract.dto';
import { ApprovalWorkflowService } from 'src/shared/services/approval-workflow.service';
import { ApprovalAction, ApprovalResourceType, ApprovalStepCode } from 'src/shared/approval/approval-workflow.types';
import { ProjectContractToApproveDto } from 'src/modules/contract/dtos/project-contract.dto';
import { EntityStatus } from 'src/shared/enums/entity-status';

@Injectable()
export class ApproveContractsProjectsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly approvalWorkflowService: ApprovalWorkflowService,
  ) {}

  async batchApproveContracts(batchApproveDto: BatchApproveProjectDto, queryDto: ProjectContractToApproveDto) {
    const { items } = batchApproveDto;
    const { projectBatchId } = queryDto;

    if (!items?.length) {
      throw new BadRequestException('Danh sách duyệt không được để trống');
    }

    if (!projectBatchId) {
      throw new BadRequestException('Đợt đồ án không được để trống');
    }

    this.assertNoDuplicateContractItems(items);

    const hasReject = items.some((item) => item.decision === ApprovalAction.Reject);

    await this.dataSource.transaction(async (manager) => {
      const selectedContracts = await this.findSelectedContracts(manager, projectBatchId, items);

      if (hasReject) {
        const rejectedItems = items.filter((item) => item.decision === ApprovalAction.Reject);
        const rejectedProjectIds = await this.findProjectIdsByContractItems(manager, projectBatchId, rejectedItems);
        const allContracts = await manager.find(ContractEntity, {
          where: { type: ContractType.PROJECT, projectBatchId },
          select: { id: true },
        });

        if (allContracts.length === 0) {
          throw new NotFoundException('Không tìm thấy hợp đồng nào trong đợt đồ án');
        }

        await this.approvalWorkflowService.batchRejectToLevel(
          manager,
          {
            resourceType: ApprovalResourceType.Contract,
            stepCode: ApprovalStepCode.Office,
            items: allContracts.map((contract) => ({
              id: contract.id,
              decision: ApprovalAction.Reject,
              notes: rejectedItems[0]?.notes,
            })),
            entityTarget: ContractEntity,
            emptyMessage: 'Không tìm thấy hợp đồng nào trong đợt đồ án',
            invalidMessage: 'Một số hợp đồng không hợp lệ',
          },
          0,
        );

        await manager.update(ProjectBatchEntity, { id: projectBatchId }, { status: EntityStatus.OPEN });

        if (rejectedProjectIds.length > 0) {
          await this.approvalWorkflowService.batchRejectToLevel(
            manager,
            {
              resourceType: ApprovalResourceType.Project,
              stepCode: ApprovalStepCode.Training,
              items: rejectedProjectIds.map((id) => ({
                id,
                decision: ApprovalAction.Reject,
                notes: rejectedItems[0]?.notes,
              })),
              entityTarget: ProjectEntity,
              emptyMessage: 'Không tìm thấy đồ án nào thuộc hợp đồng bỏ duyệt',
              invalidMessage: 'Một số đồ án thuộc hợp đồng bỏ duyệt không hợp lệ',
            },
            1,
          );
        }

        return;
      }

      await this.approvalWorkflowService.batchTransition(manager, {
        resourceType: ApprovalResourceType.Contract,
        stepCode: ApprovalStepCode.Office,
        items: selectedContracts.map((contract) => {
          const item = items.find(
            (dto) =>
              dto.visitingLecturerId === contract.visitingLecturerId &&
              dto.educationalSystemId === contract.educationalSystemId,
          )!;

          return {
            id: contract.id,
            decision: item.decision,
            notes: item.notes,
          };
        }),
        entityTarget: ContractEntity,
        emptyMessage: 'Không tìm thấy hợp đồng nào để duyệt',
        invalidMessage: 'Một số hợp đồng không hợp lệ hoặc không thuộc đợt đồ án đã chọn',
      });
    });
  }

  private async findSelectedContracts(
    manager: EntityManager,
    projectBatchId: string,
    items: BatchApproveProjectDto['items'],
  ): Promise<ContractEntity[]> {
    const contracts = await manager
      .createQueryBuilder(ContractEntity, 'contract')
      .where('contract.type = :type', { type: ContractType.PROJECT })
      .andWhere('contract.projectBatchId = :projectBatchId', { projectBatchId })
      .andWhere(
        new Brackets((qb) => {
          items.forEach((item, index) => {
            qb.orWhere(
              `(contract.visitingLecturerId = :visitingLecturerId${index} AND contract.educationalSystemId = :educationalSystemId${index})`,
              {
                [`visitingLecturerId${index}`]: item.visitingLecturerId,
                [`educationalSystemId${index}`]: item.educationalSystemId,
              },
            );
          });
        }),
      )
      .getMany();

    const contractKeys = new Set(
      contracts.map((contract) => `${contract.visitingLecturerId}:${contract.educationalSystemId}`),
    );
    const missing = items.filter((item) => !contractKeys.has(`${item.visitingLecturerId}:${item.educationalSystemId}`));

    if (missing.length > 0) {
      throw new NotFoundException('Không tìm thấy hợp đồng cần duyệt trong đợt đồ án');
    }

    return contracts;
  }

  private assertNoDuplicateContractItems(items: BatchApproveProjectDto['items']): void {
    const keys = items.map((item) => `${item.visitingLecturerId}:${item.educationalSystemId}`);
    if (new Set(keys).size !== keys.length) {
      throw new BadRequestException('Danh sách hợp đồng bị trùng lặp');
    }
  }

  private async findProjectIdsByContractItems(
    manager: EntityManager,
    projectBatchId: string,
    items: BatchApproveProjectDto['items'],
  ): Promise<string[]> {
    const rows = await manager
      .createQueryBuilder(TeachingAssignmentsEntity, 'ta')
      .select('DISTINCT project.id', 'id')
      .innerJoin('ta.project', 'project')
      .where('project.projectBatchId = :projectBatchId', { projectBatchId })
      .andWhere('project.isPublished = :isPublished', { isPublished: true })
      .andWhere(
        new Brackets((qb) => {
          items.forEach((item, index) => {
            qb.orWhere(
              `(ta.visitingLecturerId = :visitingLecturerId${index} AND project.educationalSystemId = :educationalSystemId${index})`,
              {
                [`visitingLecturerId${index}`]: item.visitingLecturerId,
                [`educationalSystemId${index}`]: item.educationalSystemId,
              },
            );
          });
        }),
      )
      .getRawMany<{ id: string }>();

    return rows.map((row) => row.id);
  }
}
