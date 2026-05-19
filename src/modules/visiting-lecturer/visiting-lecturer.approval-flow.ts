import {
  ApprovalFlowTemplate,
  ApprovalResourceType,
  ApprovalStepCode,
} from 'src/shared/approval/approval-workflow.types';

export const VISITING_LECTURER_APPROVAL_FLOW: ApprovalFlowTemplate = {
  code: 'visiting-lecturer.faculty.training.academy',
  resourceType: ApprovalResourceType.VisitingLecturer,
  steps: [
    {
      code: ApprovalStepCode.Faculty,
      label: 'Khoa duyệt',
      order: 1,
    },
    {
      code: ApprovalStepCode.Training,
      label: 'Đào tạo duyệt',
      order: 2,
    },
    {
      code: ApprovalStepCode.Academy,
      label: 'Học viện duyệt',
      order: 3,
    },
  ],
};
