export const TuitionsProject = {
  GraduateSchool: 'Cao học',
  PhdStudent: 'Nghiên cứu sinh',
  University: 'Đại học',
} as const;

export type TuitionsProject =
  (typeof TuitionsProject)[keyof typeof TuitionsProject];

export const Tuitions = {
  PayTuition: 'Đóng học phí',
  Code: 'Mật mã',
  ...TuitionsProject,
} as const;

export type Tuitions = (typeof Tuitions)[keyof typeof Tuitions];
