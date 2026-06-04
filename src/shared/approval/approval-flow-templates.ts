import { VISITING_LECTURER_APPROVAL_FLOW } from 'src/modules/visiting-lecturer/visiting-lecturer.approval-flow';
import { ApprovalFlowTemplate, ApprovalResourceType, ApprovalStepCode } from './approval-workflow.types';

const facultyStep = {
  code: ApprovalStepCode.Faculty,
  label: 'Khoa duyệt',
  order: 1,
};

const trainingStep = {
  code: ApprovalStepCode.Training,
  label: 'Đào tạo duyệt',
  order: 2,
};

const officeStep = {
  code: ApprovalStepCode.Office,
  label: 'Văn phòng duyệt',
  order: 3,
};

const academyStep = {
  code: ApprovalStepCode.Academy,
  label: 'Học viện duyệt',
  order: 3,
};

const khaoThiStep = {
  code: ApprovalStepCode.KhaoThi,
  label: 'Khảo thí duyệt',
  order: 2,
};

export const APPROVAL_FLOW_TEMPLATES: Record<ApprovalResourceType, ApprovalFlowTemplate> = {
  [ApprovalResourceType.Standard]: {
    code: 'standard.faculty.training.office',
    resourceType: ApprovalResourceType.Standard,
    steps: [facultyStep, trainingStep],
  },
  [ApprovalResourceType.Project]: {
    code: 'project.faculty.training.office',
    resourceType: ApprovalResourceType.Project,
    steps: [facultyStep, trainingStep],
  },
  [ApprovalResourceType.Contract]: {
    code: 'contract.office',
    resourceType: ApprovalResourceType.Contract,
    steps: [officeStep],
  },
  [ApprovalResourceType.VisitingLecturer]: {
    ...VISITING_LECTURER_APPROVAL_FLOW,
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
