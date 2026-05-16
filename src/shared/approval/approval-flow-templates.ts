import { ApprovalFlowTemplate, ApprovalResourceType, ApprovalStepCode } from './approval-workflow.types';

const facultyStep = {
  code: ApprovalStepCode.Faculty,
  label: 'Khoa duyệt',
  order: 1,
  approvalLevel: 1,
  rejectToLevel: 0,
  allowApproveFrom: (currentLevel: number) => currentLevel <= 0,
  allowRejectFrom: (currentLevel: number) => currentLevel <= 0,
};

const trainingStep = {
  code: ApprovalStepCode.Training,
  label: 'Đào tạo duyệt',
  order: 2,
  approvalLevel: 2,
  rejectToLevel: 0,
  allowApproveFrom: (currentLevel: number) => currentLevel === 1,
  allowRejectFrom: (currentLevel: number) => currentLevel === 1,
};

const officeStep = {
  code: ApprovalStepCode.Office,
  label: 'Văn phòng duyệt',
  order: 3,
  approvalLevel: 3,
  rejectToLevel: 1,
  allowApproveFrom: (currentLevel: number) => currentLevel >= 2,
  allowRejectFrom: (currentLevel: number) => currentLevel >= 2,
};

const academyStep = {
  code: ApprovalStepCode.Academy,
  label: 'Học viện duyệt',
  order: 3,
  approvalLevel: 3,
  rejectToLevel: 1,
  allowApproveFrom: (currentLevel: number) => currentLevel >= 2,
  allowRejectFrom: (currentLevel: number) => currentLevel >= 2,
};

const khaoThiStep = {
  code: ApprovalStepCode.KhaoThi,
  label: 'Khảo thí duyệt',
  order: 2,
  approvalLevel: 2,
  rejectToLevel: 0,
  allowApproveFrom: (currentLevel: number) => currentLevel === 1,
  allowRejectFrom: (currentLevel: number) => currentLevel === 1,
};

export const APPROVAL_FLOW_TEMPLATES: Record<ApprovalResourceType, ApprovalFlowTemplate> = {
  [ApprovalResourceType.Standard]: {
    code: 'standard.faculty.training.office',
    resourceType: ApprovalResourceType.Standard,
    steps: [facultyStep, trainingStep, officeStep],
  },
  [ApprovalResourceType.Project]: {
    code: 'project.faculty.training.office',
    resourceType: ApprovalResourceType.Project,
    steps: [facultyStep, trainingStep, officeStep],
  },
  [ApprovalResourceType.VisitingLecturer]: {
    code: 'visiting-lecturer.faculty.training.academy',
    resourceType: ApprovalResourceType.VisitingLecturer,
    steps: [facultyStep, trainingStep, academyStep],
  },
  [ApprovalResourceType.ScientificResearch]: {
    code: 'scientific-research.faculty.training.academy',
    resourceType: ApprovalResourceType.ScientificResearch,
    steps: [facultyStep, trainingStep, academyStep],
  },
  [ApprovalResourceType.ExamManagement]: {
    code: 'exam-management.faculty.khao-thi',
    resourceType: ApprovalResourceType.ExamManagement,
    steps: [facultyStep, khaoThiStep],
  },
  [ApprovalResourceType.RequestChangeLecturerInStandard]: {
    code: 'request-change-lecturer-standard.faculty.training.office',
    resourceType: ApprovalResourceType.RequestChangeLecturerInStandard,
    steps: [facultyStep, trainingStep, officeStep],
  },
  [ApprovalResourceType.RequestChangeLecturerInProject]: {
    code: 'request-change-lecturer-project.faculty.training.office',
    resourceType: ApprovalResourceType.RequestChangeLecturerInProject,
    steps: [facultyStep, trainingStep, officeStep],
  },
};
