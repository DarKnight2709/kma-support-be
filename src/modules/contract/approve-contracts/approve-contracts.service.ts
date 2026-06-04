import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ContractEntity, ContractType } from 'src/database/entities/contract.entity';
import { SemesterEntity } from 'src/database/entities/semester.entity';
import { Brackets, DataSource, EntityManager } from 'typeorm';
import { BatchApproveDto } from '../contract.dto';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { ApprovalWorkflowService } from 'src/shared/services/approval-workflow.service';
import { ApprovalAction, ApprovalResourceType, ApprovalStepCode } from 'src/shared/approval/approval-workflow.types';
import { StandardContractToApproveDto } from 'src/modules/contract/dtos/standard-contract.dto';
import { EntityStatus } from 'src/shared/enums/entity-status';
import { TeachingAssignmentsEntity } from 'src/database/entities/teaching-assignments.entity';

@Injectable()
export class ApproveContractsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly approvalWorkflowService: ApprovalWorkflowService,
  ) {}

  async batchApproveContracts(batchApproveDto: BatchApproveDto, queryDto: StandardContractToApproveDto) {
    const { items } = batchApproveDto;
    const { semesterId } = queryDto;

    if (!items?.length) {
      throw new BadRequestException('Danh sách duyệt không được để trống');
    }

    this.assertNoDuplicateContractItems(items);

    const hasReject = items.some((item) => item.decision === ApprovalAction.Reject);

    await this.dataSource.transaction(async (manager) => {
      const selectedContracts = await this.findSelectedContracts(manager, semesterId, items);

      if (hasReject) {
        const rejectedItems = items.filter((item) => item.decision === ApprovalAction.Reject);
        const rejectedStandardIds = await this.findStandardIdsByContractItems(manager, semesterId, rejectedItems);
        const allContracts = await manager.find(ContractEntity, {
          where: { type: ContractType.INVITATION, semesterId },
          select: { id: true },
        });

        if (allContracts.length === 0) {
          throw new NotFoundException('Không tìm thấy hợp đồng nào trong học kỳ');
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
            emptyMessage: 'Không tìm thấy hợp đồng nào trong học kỳ',
            invalidMessage: 'Một số hợp đồng không hợp lệ',
          },
          0,
        );

        await manager.update(SemesterEntity, { id: semesterId }, { status: EntityStatus.OPEN });

        if (rejectedStandardIds.length > 0) {
          await this.approvalWorkflowService.batchRejectToLevel(
            manager,
            {
              resourceType: ApprovalResourceType.Standard,
              stepCode: ApprovalStepCode.Training,
              items: rejectedStandardIds.map((id) => ({
                id,
                decision: ApprovalAction.Reject,
                notes: rejectedItems[0]?.notes,
              })),
              entityTarget: StandardEntity,
              emptyMessage: 'Không tìm thấy quy chuẩn nào thuộc hợp đồng bỏ duyệt',
              invalidMessage: 'Một số quy chuẩn thuộc hợp đồng bỏ duyệt không hợp lệ',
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
        invalidMessage: 'Một số hợp đồng không hợp lệ hoặc không thuộc học kỳ đã chọn',
      });
    });
  }

  private async findSelectedContracts(
    manager: EntityManager,
    semesterId: string,
    items: BatchApproveDto['items'],
  ): Promise<ContractEntity[]> {
    const qb = manager
      .createQueryBuilder(ContractEntity, 'contract')
      .where('contract.type = :type', { type: ContractType.INVITATION })
      .andWhere('contract.semesterId = :semesterId', { semesterId })
      .andWhere(
        new Brackets((qb2) => {
          items.forEach((item, index) => {
            qb2.orWhere(
              `(contract.visitingLecturerId = :visitingLecturerId${index} AND contract.educationalSystemId = :educationalSystemId${index})`,
              {
                [`visitingLecturerId${index}`]: item.visitingLecturerId,
                [`educationalSystemId${index}`]: item.educationalSystemId,
              },
            );
          });
        }),
      );

    const contracts = await qb.getMany();
    const contractKeys = new Set(
      contracts.map((contract) => `${contract.visitingLecturerId}:${contract.educationalSystemId}`),
    );
    const missing = items.filter((item) => !contractKeys.has(`${item.visitingLecturerId}:${item.educationalSystemId}`));

    if (missing.length > 0) {
      throw new NotFoundException('Không tìm thấy hợp đồng cần duyệt trong học kỳ');
    }

    return contracts;
  }

  private assertNoDuplicateContractItems(items: BatchApproveDto['items']): void {
    const keys = items.map((item) => `${item.visitingLecturerId}:${item.educationalSystemId}`);
    if (new Set(keys).size !== keys.length) {
      throw new BadRequestException('Danh sách hợp đồng bị trùng lặp');
    }
  }

  private async findStandardIdsByContractItems(
    manager: EntityManager,
    semesterId: string,
    items: BatchApproveDto['items'],
  ): Promise<string[]> {
    const qb = manager
      .createQueryBuilder(TeachingAssignmentsEntity, 'ta')
      .select('DISTINCT standard.id', 'id')
      .innerJoin('ta.standard', 'standard')
      .where('standard.semesterId = :semesterId', { semesterId })
      .andWhere('standard.isOfficial = :isOfficial', { isOfficial: true })
      .andWhere(
        new Brackets((qb2) => {
          items.forEach((item, index) => {
            qb2.orWhere(
              `(ta.visitingLecturerId = :visitingLecturerId${index} AND standard.educationalSystemId = :educationalSystemId${index})`,
              {
                [`visitingLecturerId${index}`]: item.visitingLecturerId,
                [`educationalSystemId${index}`]: item.educationalSystemId,
              },
            );
          });
        }),
      );

    const rows = await qb.getRawMany<{ id: string }>();

    return rows.map((row) => row.id);
  }
}
