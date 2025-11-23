import { Tuitions } from './tuitions.enum';

export enum EducationLevels {
  PhdStudent = 'Nghiên cứu sinh',
  University = 'Đại học',
  GraduateSchool = 'Cao học',
  Project = 'Đồ án',
}

export type EducationalSystemEnum = `${EducationLevels} (${Tuitions})`;
