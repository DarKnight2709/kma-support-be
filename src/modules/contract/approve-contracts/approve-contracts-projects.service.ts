import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ContractEntity, ContractType } from 'src/database/entities/contract.entity';
import { ProjectBatchEntity } from 'src/database/entities/project-batch.entity';
import { ProjectEntity } from 'src/database/entities/project.entity';
import { TeachingAssignmentsEntity } from 'src/database/entities/teaching-assignments.entity';
import { ApprovalAction, ApprovalResourceType, ApprovalStepCode } from 'src/shared/approval/approval-workflow.types';
import { EntityStatus } from 'src/shared/enums/entity-status';
import { ApprovalWorkflowService } from 'src/shared/services/approval-workflow.service';
import { DataSource, EntityManager, In } from 'typeorm';
import { BatchApproveProjectDto } from '../contract.dto';

@Injectable()
export class ApproveContractsProjectsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly approvalWorkflowService: ApprovalWorkflowService,
  ) {}

  async batchApproveContracts(batchApproveDto: BatchApproveProjectDto) {
    const { items } = batchApproveDto;

    if (!items?.length) {
      throw new BadRequestException('Danh sách duyệt không được để trống');
    }

    this.assertNoDuplicateContractItems(items);

    const hasReject = items.some((item) => item.decision === ApprovalAction.Reject);

    await this.dataSource.transaction(async (manager) => {
      const contractIds = items.map((item) => item.contractId);
      const selectedContracts = await manager.find(ContractEntity, {
        where: { id: In(contractIds), type: ContractType.PROJECT },
      });
      const foundIds = new Set(selectedContracts.map((contract) => contract.id));
      const missing = items.filter((item) => !foundIds.has(item.contractId));

      if (missing.length > 0) {
        throw new NotFoundException('Không tìm thấy hợp đồng cần duyệt trong đợt đồ án');
      }

      if (hasReject) {
        const itemMap = new Map(items.map((item) => [item.contractId, item]));
        const rejectedContracts = selectedContracts.filter(
          (contract) => itemMap.get(contract.id)?.decision === ApprovalAction.Reject,
        );
        const rejectedContractsByProjectBatch = rejectedContracts.reduce((map, contract) => {
          if (!contract.projectBatchId) {
            throw new BadRequestException('Hợp đồng không thuộc đợt đồ án hợp lệ');
          }

          const contractsInProjectBatch = map.get(contract.projectBatchId) ?? [];
          contractsInProjectBatch.push(contract);
          map.set(contract.projectBatchId, contractsInProjectBatch);
          return map;
        }, new Map<string, ContractEntity[]>());

        for (const [projectBatchId, contractsInProjectBatch] of rejectedContractsByProjectBatch.entries()) {
          const rejectedProjectItems = await this.findProjectItemsByContracts(
            manager,
            contractsInProjectBatch,
            itemMap,
          );
          const allContracts = await manager.find(ContractEntity, {
            where: { type: ContractType.PROJECT, projectBatchId },
            select: { id: true },
          });

          if (allContracts.length === 0) {
            throw new NotFoundException('Không tìm thấy hợp đồng nào trong đợt đồ án');
          }

          const notes = itemMap.get(contractsInProjectBatch[0].id)?.notes;

          await manager.remove(
            ContractEntity,
            allContracts.map((contract) => ({ id: contract.id })),
          );
          await manager.update(ProjectBatchEntity, { id: projectBatchId }, { status: EntityStatus.OPEN });

          if (rejectedProjectItems.length > 0) {
            await this.approvalWorkflowService.batchRejectToLevel(
              manager,
              {
                resourceType: ApprovalResourceType.Project,
                stepCode: ApprovalStepCode.Training,
                items: rejectedProjectItems,
                entityTarget: ProjectEntity,
                emptyMessage: 'Không tìm thấy đồ án nào thuộc hợp đồng bỏ duyệt',
                invalidMessage: 'Một số đồ án thuộc hợp đồng bỏ duyệt không hợp lệ',
              },
              1,
            );
          }
        }

        return;
      }

      await this.approvalWorkflowService.batchTransition(manager, {
        resourceType: ApprovalResourceType.Contract,
        stepCode: ApprovalStepCode.Office,
        items: selectedContracts.map((contract) => {
          const item = items.find((dto) => dto.contractId === contract.id)!;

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

  private assertNoDuplicateContractItems(items: BatchApproveProjectDto['items']): void {
    const keys = items.map((item) => item.contractId);
    if (new Set(keys).size !== keys.length) {
      throw new BadRequestException('Danh sách hợp đồng bị trùng lặp');
    }
  }

  private async findProjectItemsByContracts(
    manager: EntityManager,
    contracts: ContractEntity[],
    itemMap: Map<string, BatchApproveProjectDto['items'][number]>,
  ) {
    const projectBatchId = contracts[0]?.projectBatchId;
    if (!projectBatchId) {
      return [];
    }

    const itemByProjectId = new Map<string, { id: string; decision: ApprovalAction; notes?: string }>();

    for (const contract of contracts) {
      const rows = await manager
        .createQueryBuilder(TeachingAssignmentsEntity, 'ta')
        .select('DISTINCT project.id', 'id')
        .innerJoin('ta.project', 'project')
        .where('project.projectBatchId = :projectBatchId', { projectBatchId })
        .andWhere('project.isPublished = :isPublished', { isPublished: true })
        .andWhere('ta.visitingLecturerId = :visitingLecturerId', {
          visitingLecturerId: contract.visitingLecturerId,
        })
        .andWhere('project.educationalSystemId = :educationalSystemId', {
          educationalSystemId: contract.educationalSystemId,
        })
        .getRawMany<{ id: string }>();

      for (const row of rows) {
        if (!itemByProjectId.has(row.id)) {
          itemByProjectId.set(row.id, {
            id: row.id,
            decision: ApprovalAction.Reject,
            notes: itemMap.get(contract.id)?.notes,
          });
        }
      }
    }

    return [...itemByProjectId.values()];
  }
}
