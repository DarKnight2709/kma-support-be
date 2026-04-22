import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';
import { ApprovalWorkflowEntity } from 'src/database/entities/approval-workflow.entity';
import { ApprovalInstanceEntity } from 'src/database/entities/approval-instance.entity';
import { ApprovalStepInstanceEntity } from 'src/database/entities/approval-step-instance.entity';
import { ApprovalWorkflowStatus } from 'src/shared/enums/approval-status';

@Injectable()
export class ApprovalWorkflowService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(ApprovalWorkflowEntity)
    private workflowRepo: Repository<ApprovalWorkflowEntity>,
    @InjectRepository(ApprovalInstanceEntity)
    private instanceRepo: Repository<ApprovalInstanceEntity>,
    @InjectRepository(ApprovalStepInstanceEntity)
    private stepInstanceRepo: Repository<ApprovalStepInstanceEntity>,
  ) {}

  getListResource() {
    return this.dataSource.entityMetadatas
      .filter((metadata) => {
        // chỉ lấy entity hợp lệ
        if (!metadata.name.includes('Entity') || !metadata.comment) {
          return false;
        }

        // check xem có relation tới ApprovalInstanceEntity không
        return metadata.relations.some((relation) => {
          return relation.inverseEntityMetadata?.target === ApprovalInstanceEntity;
        });
      })
      .map((metadata) => {
        return {
          code: metadata.name,
          name: metadata.comment,
        };
      });
  }

  /**
   * Khởi tạo quy trình phê duyệt cho một entity
   * @param workflowCode Mã workflow là code trong resource ở trên (ví dụ: 'CONTRACT_APPROVAL')
   * @returns ApprovalInstanceEntity đã được tạo
   */
  async initiateApproval(workflowCode: string): Promise<ApprovalInstanceEntity> {
    const workflow = await this.workflowRepo.findOne({
      where: { code: workflowCode, isActive: true },
      relations: { steps: true },
    });

    if (!workflow) {
      throw new NotFoundException('Không tìm thấy workflow');
    }

    // Tạo approval instance
    return this.instanceRepo.create({
      workflow,
      status: ApprovalWorkflowStatus.IN_PROGRESS,
    });
  }
}
