export const semesterSelection = {
  id: true,
  name: true,
  status: true,
  academicYear: {
    id: true,
    yearCode: true,
    status: true,
  },
};

export const projectBatchSelection = {
  id: true,
  name: true,
  status: true,
  academicYear: {
    id: true,
    yearCode: true,
    status: true,
  },
};

export const educationalSystemSelection = {
  id: true,
  educationLevels: true,
  tuitions: true,
  coefficient: true,
  officeHoursCoefficient: true,
  outsideOfficeHoursCoefficient: true,
  countLecturer: true,
  studentCategory: true,
};

export const facultyDepartmentSelection = {
  id: true,
  name: true,
  code: true,
};

export const courseSelection = {
  id: true,
  courseName: true,
  courseCode: true,
};

export const lecturerSelection = {
  id: true,
  fullName: true,
  code: true,
};

export const approvalWorkflowInstanceSelection = {
  id: true,
  resourceType: true,
  currentLevel: true,
  approvalStatus: true,
  status: true,
};

export const visitingLecturerSelection = {
  id: true,
  fullName: true,
  code: true,
  approvalWorkflowInstance: approvalWorkflowInstanceSelection,
};

export const teachingAssignmentSelection = {
  id: true,
  role: true,
  type: true,
  lecturerId: true,
  lecturer: lecturerSelection,
  visitingLecturerId: true,
  visitingLecturer: visitingLecturerSelection,
};
