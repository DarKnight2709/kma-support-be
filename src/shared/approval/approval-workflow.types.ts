import { EntityTarget, FindOptionsRelations, FindOptionsSelect, FindOptionsWhere } from 'typeorm';

export enum ApprovalResourceType {
  Standard = 'standard',
  Project = 'project',
  Contract = 'contract',
  VisitingLecturer = 'visiting_lecturer',
  ScientificResearch = 'scientific_research',
  ExamManagement = 'exam_management',
  RequestChangeLecturerInStandard = 'request_change_lecturer_in_standard',
  RequestChangeLecturerInProject = 'request_change_lecturer_in_project',
}

export enum ApprovalStepCode {
  Faculty = 'faculty',
  Training = 'training',
  Office = 'office',
  Academy = 'academy',
  KhaoThi = 'khao_thi',
}

export enum ApprovalAction {
  Approve = 'approve',
  Reject = 'reject',
}

export enum ApprovalInstanceStatus {
  Pending = 'pending',
  InProgress = 'in_progress',
  Completed = 'completed',
  Rejected = 'rejected',
}

export interface ApprovalEntityState {
  id: string;
  notes?: string | null;
}

export interface ApprovalTransitionItem {
  id: string;
  decision: ApprovalAction;
  notes?: string;
}

export interface ApprovalStepTemplate {
  code: ApprovalStepCode;
  label: string;
  order: number;
}

export interface ApprovalFlowTemplate {
  code: string;
  resourceType: ApprovalResourceType;
  steps: ApprovalStepTemplate[];
}

export interface ApprovalBatchTransitionOptions<T extends ApprovalEntityState> {
  resourceType: ApprovalResourceType;
  stepCode: ApprovalStepCode;
  items: ApprovalTransitionItem[];
  entityTarget: EntityTarget<T>;
  where?: FindOptionsWhere<T> | FindOptionsWhere<T>[];
  select?: FindOptionsSelect<T>;
  relations?: FindOptionsRelations<T>;
  emptyMessage: string;
  invalidMessage: string;
  beforeSave?: (entity: T, item: ApprovalTransitionItem, isApprove: boolean) => void;
  validateEntities?: (entities: T[]) => void | Promise<void>;
}

export interface ApprovalTransitionResult<T extends ApprovalEntityState> {
  updated: number;
  entities: T[];
}
