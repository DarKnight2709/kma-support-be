export const EducationLevelsProject = {
  Project: 'Đồ án',
} as const;

export type EducationLevelsProject =
  (typeof EducationLevelsProject)[keyof typeof EducationLevelsProject];

export const EducationLevels = {
  PhdStudent: 'Nghiên cứu sinh',
  University: 'Đại học',
  GraduateSchool: 'Cao học',
  ...EducationLevelsProject,
} as const;

export type EducationLevels =
  (typeof EducationLevels)[keyof typeof EducationLevels];
