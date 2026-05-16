import { EntityTarget, FindOptionsRelations, FindOptionsSelect, FindOptionsWhere } from 'typeorm';

export enum ApprovalResourceType {
  Standard = 'standard',
  Project = 'project',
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

export interface ApprovalBatchItem {
  id: string;
  isApprove?: boolean;
  notes?: string;
}

export interface ApprovalStepTemplate {
  code: ApprovalStepCode;
  label: string;
  order: number;
  approvalLevel: number;
  rejectToLevel: number;
  allowApproveFrom: (currentLevel: number) => boolean;
  allowRejectFrom: (currentLevel: number) => boolean;
}

export interface ApprovalFlowTemplate {
  code: string;
  resourceType: ApprovalResourceType;
  steps: ApprovalStepTemplate[];
}

export interface ApprovalBatchTransitionOptions<T extends ApprovalEntityState> {
  resourceType: ApprovalResourceType;
  stepCode: ApprovalStepCode;
  items: ApprovalBatchItem[];
  entityTarget: EntityTarget<T>;
  where?: FindOptionsWhere<T> | FindOptionsWhere<T>[];
  select?: FindOptionsSelect<T>;
  relations?: FindOptionsRelations<T>;
  emptyMessage: string;
  invalidMessage: string;
  requireDecision?: boolean;
  defaultApproveWhenMissing?: boolean;
  beforeSave?: (entity: T, item: ApprovalBatchItem) => void;
  validateEntities?: (entities: T[]) => void | Promise<void>;
}

export interface ApprovalTransitionResult<T extends ApprovalEntityState> {
  updated: number;
  entities: T[];
}
