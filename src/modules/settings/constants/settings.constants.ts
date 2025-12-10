import { EducationLevels } from 'src/shared/enums/education-levels.enum';
import { KyHoc } from 'src/shared/enums/semester.enum';
import { Tuitions } from 'src/shared/enums/tuitions.enum';

/**
 * Các giá trị mặc định cho cấu hình hệ thống
 */
export const SETTINGS_DEFAULT_VALUES = {
  CROWDED_CLASS_COEFFICIENT: [
    { min: 41, max: 50, coefficient: 1.1 },
    { min: 51, max: 65, coefficient: 1.2 },
    { min: 66, max: 80, coefficient: 1.3 },
    { min: 81, max: 100, coefficient: 1.4 },
    { min: 101, coefficient: 1.5 },
  ],
  STANDARD_NUMBER_OF_PERIODS: {
    lectureHours: 300,
    excessHours: 330,
    researchHours: 170,
  },
  OVERTIME_COEFFICIENT: {
    [EducationLevels.University]: {
      officeHours: 1.0,
      outsideOfficeHours: 1.5,
    },
    [EducationLevels.GraduateSchool]: {
      officeHours: 1.5,
      outsideOfficeHours: 2.25,
    },
    [EducationLevels.PhdStudent]: {
      officeHours: 2.0,
      outsideOfficeHours: 3.0,
    },
  },
  DEFAULT_SETTING: {
    academicYearId: '',
    semester: KyHoc.KI_1_1,
    educationalSystemId: '8d696b6b-0e5d-44fd-ac4a-3d5c71b7a893',
    limit: 50,
  },
  PROJECT_STANDARD_HOURS: {
    // Cao học (Thạc sĩ)
    [Tuitions.GraduateSchool]: {
      firstLecturer: 25,
      secondLecturer: 15,
      total: 40,
    },

    // Nghiên cứu sinh (Tiến sĩ)
    [Tuitions.PhdStudent]: {
      firstLecturer: 120,
      secondLecturer: 80,
      total: 200,
    },

    // Đại học
    [Tuitions.University]: {
      firstLecturer: 12,
      secondLecturer: 8,
      total: 20,
    },
  },
} as const;
