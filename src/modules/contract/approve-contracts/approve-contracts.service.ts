import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ContractEntity, ContractType } from 'src/database/entities/contract.entity';
import { SemesterEntity } from 'src/database/entities/semester.entity';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { TeachingAssignmentsEntity } from 'src/database/entities/teaching-assignments.entity';
import { ApprovalAction, ApprovalResourceType, ApprovalStepCode } from 'src/shared/approval/approval-workflow.types';
import { EntityStatus } from 'src/shared/enums/entity-status';
import { ApprovalWorkflowService } from 'src/shared/services/approval-workflow.service';
import { Brackets, DataSource, EntityManager, In } from 'typeorm';
import { BatchApproveDto } from '../contract.dto';

@Injectable()
export class ApproveContractsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly approvalWorkflowService: ApprovalWorkflowService,
  ) {}

  async batchApproveContracts(batchApproveDto: BatchApproveDto) {
    const { items } = batchApproveDto;

    if (!items.length) {
      throw new BadRequestException('Danh sách duyệt không được để trống');
    }

    this.assertNoDuplicateContractItems(items);

    const hasReject = items.some((item) => item.decision === ApprovalAction.Reject);

    await this.dataSource.transaction(async (manager) => {
      const contractIds = items.map((item) => item.contractId);
      const selectedContracts = await manager.find(ContractEntity, {
        where: { id: In(contractIds), type: ContractType.INVITATION },
      });
      const foundIds = new Set(selectedContracts.map((contract) => contract.id));
      const missing = items.filter((item) => !foundIds.has(item.contractId));

      if (missing.length > 0) {
        throw new NotFoundException('Không tìm thấy hợp đồng cần duyệt trong học kỳ');
      }

      if (hasReject) {
        const itemMap = new Map(items.map((item) => [item.contractId, item]));
        const rejectedContracts = selectedContracts.filter(
          (contract) => itemMap.get(contract.id)?.decision === ApprovalAction.Reject,
        );
        const rejectedContractsBySemester = rejectedContracts.reduce((map, contract) => {
          if (!contract.semesterId) {
            throw new BadRequestException('Hợp đồng không thuộc học kỳ hợp lệ');
          }

          const contractsInSemester = map.get(contract.semesterId) ?? [];
          contractsInSemester.push(contract);
          map.set(contract.semesterId, contractsInSemester);
          return map;
        }, new Map<string, ContractEntity[]>());

        for (const [semesterId, contractsInSemester] of rejectedContractsBySemester.entries()) {
          const rejectedStandardItems = await this.findStandardItemsByContracts(manager, contractsInSemester, itemMap);
          const allContracts = await manager.find(ContractEntity, {
            where: { type: ContractType.INVITATION, semesterId },
            select: { id: true },
          });

          if (allContracts.length === 0) {
            throw new NotFoundException('Không tìm thấy hợp đồng nào trong học kỳ');
          }

          await manager.remove(
            ContractEntity,
            allContracts.map((contract) => ({ id: contract.id })),
          );
          await manager.update(SemesterEntity, { id: semesterId }, { status: EntityStatus.OPEN });

          if (rejectedStandardItems.length > 0) {
            await this.approvalWorkflowService.batchRejectToLevel(
              manager,
              {
                resourceType: ApprovalResourceType.Standard,
                stepCode: ApprovalStepCode.Training,
                items: rejectedStandardItems,
                entityTarget: StandardEntity,
                emptyMessage: 'Không tìm thấy quy chuẩn nào thuộc hợp đồng bỏ duyệt',
                invalidMessage: 'Một số quy chuẩn thuộc hợp đồng bỏ duyệt không hợp lệ',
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
        invalidMessage: 'Một số hợp đồng không hợp lệ hoặc không thuộc học kỳ đã chọn',
      });
    });
  }

  private assertNoDuplicateContractItems(items: BatchApproveDto['items']): void {
    const keys = items.map((item) => item.contractId);
    if (new Set(keys).size !== keys.length) {
      throw new BadRequestException('Danh sách hợp đồng bị trùng lặp');
    }
  }

  private async findStandardItemsByContracts(
    manager: EntityManager,
    contracts: ContractEntity[],
    itemMap: Map<string, BatchApproveDto['items'][number]>,
  ) {
    const semesterId = contracts[0]?.semesterId;
    if (!semesterId) {
      return [];
    }

    const itemByStandardId = new Map<string, { id: string; decision: ApprovalAction; notes?: string }>();

    for (const contract of contracts) {
      const rows = await manager
        .createQueryBuilder(TeachingAssignmentsEntity, 'ta')
        .select('DISTINCT standard.id', 'id')
        .innerJoin('ta.standard', 'standard')
        .where('standard.semesterId = :semesterId', { semesterId })
        .andWhere('standard.isOfficial = :isOfficial', { isOfficial: true })
        .andWhere('ta.visitingLecturerId = :visitingLecturerId', {
          visitingLecturerId: contract.visitingLecturerId,
        })
        .andWhere('standard.educationalSystemId = :educationalSystemId', {
          educationalSystemId: contract.educationalSystemId,
        })
        .getRawMany<{ id: string }>();

      for (const row of rows) {
        if (!itemByStandardId.has(row.id)) {
          itemByStandardId.set(row.id, {
            id: row.id,
            decision: ApprovalAction.Reject,
            notes: itemMap.get(contract.id)?.notes,
          });
        }
      }
    }

    return [...itemByStandardId.values()];
  }
}
