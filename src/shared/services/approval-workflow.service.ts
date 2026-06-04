import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ClsService } from 'nestjs-cls';
import { ApprovalWorkflowHistoryEntity } from 'src/database/entities/approval-workflow-history.entity';
import { ApprovalWorkflowInstanceEntity } from 'src/database/entities/approval-workflow-instance.entity';
import { MyClsStore } from 'src/shared/interfaces/my-cls-store.interface';
import { EntityManager, In } from 'typeorm';
import { APPROVAL_FLOW_TEMPLATES } from '../approval/approval-flow-templates';
import {
  ApprovalAction,
  ApprovalBatchTransitionOptions,
  ApprovalEntityState,
  ApprovalFlowTemplate,
  ApprovalInstanceStatus,
  ApprovalStepCode,
  ApprovalTransitionItem,
  ApprovalTransitionResult,
} from '../approval/approval-workflow.types';
import { ApprovalStatus } from '../enums/approval-status';

@Injectable()
export class ApprovalWorkflowService {
  constructor(private readonly cls: ClsService<MyClsStore>) {}

  async getHistory(
    manager: EntityManager,
    resourceType: ApprovalWorkflowHistoryEntity['resourceType'],
    resourceId: string,
  ) {
    return manager.find(ApprovalWorkflowHistoryEntity, {
      where: { resourceType, resourceId },
      order: { createdAt: 'ASC' },
    });
  }

  async batchTransition<T extends ApprovalEntityState>(
    manager: EntityManager,
    options: ApprovalBatchTransitionOptions<T>,
  ): Promise<ApprovalTransitionResult<T>> {
    const ids = this.extractUniqueIds(options.items);
    const template = APPROVAL_FLOW_TEMPLATES[options.resourceType];
    const step = template.steps.find((item) => item.code === options.stepCode);

    if (!step) {
      throw new BadRequestException('Cấp duyệt không thuộc quy trình của tài nguyên này');
    }

    const entities = await manager.find(options.entityTarget, {
      where: {
        id: In(ids),
        ...(Array.isArray(options.where) ? {} : options.where),
      } as any,
      select: options.select,
      relations: options.relations,
    });

    if (entities.length === 0) {
      throw new NotFoundException(options.emptyMessage);
    }

    this.assertAllEntitiesFound(entities, ids, options.invalidMessage);

    if (options.validateEntities) {
      await options.validateEntities(entities);
    }

    const dtoMap = new Map(options.items.map((item) => [item.id, item]));
    const instances = await this.loadOrCreateInstances(manager, options.resourceType, ids, template.code, entities);
    const instanceMap = new Map(instances.map((instance) => [instance.resourceId, instance]));
    const histories: ApprovalWorkflowHistoryEntity[] = [];

    for (const entity of entities) {
      const item = dtoMap.get(entity.id)!;
      const isApprove = item.decision === ApprovalAction.Approve;
      const instance = instanceMap.get(entity.id)!;
      const fromLevel = instance.currentLevel ?? 0;
      const fromStatus = instance.approvalStatus ?? ApprovalStatus.PENDING;

      this.assertTransitionAllowed(template, step.code, fromLevel, isApprove);

      const toLevel = isApprove ? fromLevel + 1 : fromLevel - 1;
      const toStatus = isApprove ? ApprovalStatus.APPROVED : ApprovalStatus.REJECTED;

      entity.notes = isApprove ? (entity.notes ?? '') : item.notes || entity.notes;

      options.beforeSave?.(entity, item, isApprove);

      instance.currentLevel = toLevel;
      instance.approvalStatus = toStatus;
      instance.status = this.resolveInstanceStatus(template.steps.length, toLevel, isApprove);

      histories.push(
        manager.create(ApprovalWorkflowHistoryEntity, {
          resourceType: options.resourceType,
          resourceId: entity.id,
          templateCode: template.code,
          stepCode: step.code,
          action: isApprove ? ApprovalAction.Approve : ApprovalAction.Reject,
          fromLevel,
          toLevel,
          fromStatus,
          toStatus,
          notes: item.notes ?? null,
          actorUserId: this.cls.get('auditContext')?.user?.id ?? null,
        }),
      );
    }

    await manager.save(options.entityTarget, entities);
    await manager.save(ApprovalWorkflowInstanceEntity, instances);
    await manager.save(ApprovalWorkflowHistoryEntity, histories);

    return { updated: entities.length, entities };
  }

  async batchRejectToLevel<T extends ApprovalEntityState>(
    manager: EntityManager,
    options: ApprovalBatchTransitionOptions<T>,
    toLevel: number,
  ): Promise<ApprovalTransitionResult<T>> {
    const ids = this.extractUniqueIds(options.items);
    const template = APPROVAL_FLOW_TEMPLATES[options.resourceType];
    const step = template.steps.find((item) => item.code === options.stepCode);

    if (!step) {
      throw new BadRequestException('Cấp duyệt không thuộc quy trình của tài nguyên này');
    }

    const entities = await manager.find(options.entityTarget, {
      where: {
        id: In(ids),
        ...(Array.isArray(options.where) ? {} : options.where),
      } as any,
      select: options.select,
      relations: options.relations,
    });

    if (entities.length === 0) {
      throw new NotFoundException(options.emptyMessage);
    }

    this.assertAllEntitiesFound(entities, ids, options.invalidMessage);

    if (options.validateEntities) {
      await options.validateEntities(entities);
    }

    const dtoMap = new Map(options.items.map((item) => [item.id, item]));
    const instances = await this.loadOrCreateInstances(manager, options.resourceType, ids, template.code, entities);
    const instanceMap = new Map(instances.map((instance) => [instance.resourceId, instance]));
    const histories: ApprovalWorkflowHistoryEntity[] = [];

    for (const entity of entities) {
      const item = dtoMap.get(entity.id)!;
      const instance = instanceMap.get(entity.id)!;
      const fromLevel = instance.currentLevel ?? 0;
      const fromStatus = instance.approvalStatus ?? ApprovalStatus.PENDING;

      entity.notes = item.notes || entity.notes;

      options.beforeSave?.(entity, item, false);

      instance.currentLevel = toLevel;
      instance.approvalStatus = ApprovalStatus.REJECTED;
      instance.status = ApprovalInstanceStatus.Rejected;

      histories.push(
        manager.create(ApprovalWorkflowHistoryEntity, {
          resourceType: options.resourceType,
          resourceId: entity.id,
          templateCode: template.code,
          stepCode: step.code,
          action: ApprovalAction.Reject,
          fromLevel,
          toLevel,
          fromStatus,
          toStatus: ApprovalStatus.REJECTED,
          notes: item.notes ?? null,
          actorUserId: this.cls.get('auditContext')?.user?.id ?? null,
        }),
      );
    }

    await manager.save(options.entityTarget, entities);
    await manager.save(ApprovalWorkflowInstanceEntity, instances);
    await manager.save(ApprovalWorkflowHistoryEntity, histories);

    return { updated: entities.length, entities };
  }

  private extractUniqueIds(items: ApprovalTransitionItem[]): string[] {
    if (!items?.length) {
      throw new BadRequestException('Danh sách duyệt không được để trống');
    }

    const ids = [...new Set(items.map((item) => item.id))];

    if (ids.length !== items.length) {
      throw new BadRequestException('Danh sách ID bị trùng lặp');
    }

    if (items.some((item) => ![ApprovalAction.Approve, ApprovalAction.Reject].includes(item.decision))) {
      throw new BadRequestException('Quyết định duyệt không hợp lệ');
    }

    return ids;
  }

  private assertAllEntitiesFound<T extends ApprovalEntityState>(entities: T[], ids: string[], message: string): void {
    const foundIds = new Set(entities.map((entity) => entity.id));
    const missingIds = ids.filter((id) => !foundIds.has(id));
    if (missingIds.length > 0) {
      throw new BadRequestException(message);
    }
  }

  private assertTransitionAllowed(
    template: ApprovalFlowTemplate,
    stepCode: ApprovalStepCode,
    currentLevel: number,
    isApprove: boolean,
  ): void {
    const stepIndex = template.steps.findIndex((step) => step.code === stepCode);
    const expectedStep = template.steps[currentLevel];
    const canApprove = isApprove && expectedStep?.code === stepCode;
    const canRejectPreviousStep = !isApprove && stepIndex > 0 && currentLevel === stepIndex;
    const canRejectFinalStep = !isApprove && stepIndex === template.steps.length - 1 && currentLevel === stepIndex + 1;

    if (!canApprove && !canRejectPreviousStep && !canRejectFinalStep) {
      throw new BadRequestException(
        `Không thể ${isApprove ? 'duyệt' : 'từ chối'} bước này. Bước đang chờ là ${
          expectedStep?.label ?? 'đã hoàn tất'
        }`,
      );
    }
  }

  private async loadOrCreateInstances<T extends ApprovalEntityState>(
    manager: EntityManager,
    resourceType: ApprovalWorkflowInstanceEntity['resourceType'],
    ids: string[],
    templateCode: string,
    entities: T[],
  ): Promise<ApprovalWorkflowInstanceEntity[]> {
    const existing = await manager.find(ApprovalWorkflowInstanceEntity, {
      where: { resourceType, resourceId: In(ids) },
    });
    const existingMap = new Map(existing.map((instance) => [instance.resourceId, instance]));

    for (const entity of entities) {
      if (!existingMap.has(entity.id)) {
        existing.push(
          manager.create(ApprovalWorkflowInstanceEntity, {
            resourceType,
            resourceId: entity.id,
            templateCode,
            currentLevel: 0,
            approvalStatus: ApprovalStatus.PENDING,
            status: ApprovalInstanceStatus.Pending,
          }),
        );
      }
    }

    return existing;
  }

  private resolveInstanceStatus(maxLevel: number, toLevel: number, isApprove: boolean): ApprovalInstanceStatus {
    if (!isApprove) {
      return ApprovalInstanceStatus.Rejected;
    }

    if (toLevel >= maxLevel) {
      return ApprovalInstanceStatus.Completed;
    }

    return toLevel > 0 ? ApprovalInstanceStatus.InProgress : ApprovalInstanceStatus.Pending;
  }
}
