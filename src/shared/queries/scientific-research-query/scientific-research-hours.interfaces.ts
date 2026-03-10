// ============================================================
// INTERFACES & TYPES
// ============================================================

import {
  DynamicFieldDefinition,
  DynamicFieldValues,
} from 'src/modules/scientific-research/interfaces/dynamic-field.interface';

export interface ScientificResearchQueryFilters {
  scientificResearchId?: string;
  userId?: string;
  facultyDepartmentId?: string | string[];
  academicYearId?: string;
  typeId?: string;
}

// ---------- Raw query result shapes (TypeORM relations) ----------

export interface AcademicYearRaw {
  id: string;
  yearCode: string;
}

export interface FacultyDepartmentRaw {
  id: string;
  name: string;
  code: string;
}

export interface UserRaw {
  id: string;
  fullName: string;
  code: string;
  email: string;
  facultyDepartment?: FacultyDepartmentRaw | null;
}

export interface ScientificResearchTypeRaw {
  id: string;
  name: string;
  standardHours: number;
  parent?: ScientificResearchTypeParentRaw | null;
}

export interface ScientificResearchTypeParentRaw {
  id: string;
  name: string;
  divideEqually: boolean;
  withFacultyDepartment: boolean;
  fieldDefinitions: DynamicFieldDefinition[];
}

export interface ScientificResearchMemberExternal {
  fullName: string;
  workUnit: string;
}

/** Shape của một NCKH được load từ TypeORM với đầy đủ relations */
export interface ScientificResearchRaw {
  id: string;
  name: string;
  dynamicFields?: Record<string, any>;
  fieldValues?: DynamicFieldValues;
  facultyDepartmentId: string | null;
  facultyDepartment?: FacultyDepartmentRaw | null;
  type: ScientificResearchTypeRaw;
  academicYears: AcademicYearRaw[];
  mainAuthors: UserRaw[];
  externalMainAuthors: ScientificResearchMemberExternal[];
  members: UserRaw[];
  externalMembers: ScientificResearchMemberExternal[];
}

// ---------- Computed shapes ----------

export interface StandardHoursBreakdown {
  /** T: giờ chuẩn của loại nghiên cứu */
  totalStandardHours: number;
  /** T / yearsCount */
  standardHoursPerYear: number;
  /** Số tác giả chính (trong + ngoài) */
  mainAuthorsCount: number;
  /** Số thành viên (trong + ngoài) */
  membersCount: number;
  /** mainAuthorsCount + membersCount */
  totalMembersCount: number;
  /** Số năm học */
  yearsCount: number;
  /** Giờ chuẩn mỗi tác giả chính (tổng, không chia năm) */
  leaderHoursPerPerson: number;
  /** Giờ chuẩn mỗi tác giả chính / năm */
  leaderHoursPerPersonPerYear: number;
  /** Tổng giờ chuẩn nhóm tác giả chính */
  totalLeaderHours: number;
  /** Giờ chuẩn mỗi thành viên (tổng, không chia năm) */
  memberHoursPerPerson: number;
  /** Giờ chuẩn mỗi thành viên / năm */
  memberHoursPerPersonPerYear: number;
  /** Tổng giờ chuẩn nhóm thành viên */
  totalMemberHours: number;
}

export interface UserStandardHoursDetail {
  scientificResearchId: string;
  scientificResearchName: string;
  typeName: string;
  typeStandardHours: number;
  divideEqually: boolean;
  mainAuthorsCount: number;
  membersCount: number;
  totalMembersCount: number;
  yearsCount: number;
  isMainAuthor: boolean;
  /** Giờ chuẩn của user này trong nghiên cứu này, đã chia theo số năm */
  standardHoursPerYear: number;
}

export interface UserStandardHoursSummary {
  userId: string;
  totalStandardHours: number;
  researchCount: number;
  asMainAuthorCount: number;
  asMemberCount: number;
}

export interface UserWithResearches {
  userId: string;
  fullName: string;
  code: string;
  facultyDepartmentId?: string;
  facultyDepartmentName?: string;
  totalStandardHours: number;
  researchCount: number;
  asMainAuthorCount: number;
  asMemberCount: number;
  researches: ResearchItemForUser[];
}

export interface ResearchItemForUser {
  scientificResearchId: string;
  scientificResearchName: string;
  fieldValues?: DynamicFieldValues;
  type: {
    id: string;
    name: string;
    standardHours: number;
    parent: {
      id: string;
      name: string;
      fieldDefinitions: DynamicFieldDefinition[];
    } | null;
  };
  facultyDepartment: FacultyDepartmentRaw | null;
  academicYears: AcademicYearRaw[];
  mainAuthors: UserRaw[];
  externalMainAuthors: ScientificResearchMemberExternal[];
  members: UserRaw[];
  externalMembers: ScientificResearchMemberExternal[];
  isMainAuthor: boolean;
  standardHoursPerYear: number;
  totalMembersCount: number;
  yearsCount: number;
}

export interface StatsByType {
  parentTypeId: string;
  parentTypeName: string;
  typeId: string;
  typeName: string;
  researchCount: number;
  totalStandardHoursPerYear: number;
  totalStandardHours: number;
}

export interface DetailedStatsByType {
  id: string;
  name: string;
  totalStandardHours: number;
  children: {
    id: string;
    name: string;
    totalStandardHours: number;
    researches: ResearchHoursResearchItem[];
  }[];
}

export interface ResearchDetailItem {
  id: string;
  name: string;
  fieldValues: DynamicFieldValues | null;
  facultyDepartment: FacultyDepartmentRaw | null;
  academicYears: AcademicYearRaw[];
  totalStandardHours: number;
  mainAuthors: ParticipantDetail[];
  externalMainAuthors: ScientificResearchMemberExternal[];
  members: ParticipantDetail[];
  externalMembers: ScientificResearchMemberExternal[];
}

export interface ParticipantDetail extends UserRaw {
  isMainAuthor: boolean;
  /** Giờ chuẩn của user trong NCKH này (vì đã filter theo năm) */
  standardHours: number;
  /** Tổng giờ chuẩn của user trong tất cả NCKH của năm đó */
  totalStandardHoursPerYear: number;
}

export interface StatsByFacultyDepartment {
  facultyDepartmentId: string;
  facultyDepartmentName: string;
  facultyDepartmentCode: string;
  researchCount: number;
  totalStandardHoursPerYear: number;
  scientificResearches: ResearchDetailItem[];
}

// ---------- Raw report (no groupBy) ----------

export interface ResearchHoursYearSummary {
  /** Tổng số NCKH trong tập dữ liệu (sau filter cơ bản) */
  researchCount: number;
  /** Tổng giờ chuẩn của tất cả giảng viên nội bộ trong năm đó */
  totalStandardHours: number;
  /** Số giảng viên nội bộ unique xuất hiện trong tập dữ liệu */
  internalLecturerCount: number;
}

export interface ResearchHoursResearchItem extends ResearchDetailItem {
  type: {
    id: string;
    name: string;
    standardHours: number;
    parent: {
      id: string;
      name: string;
      divideEqually: boolean;
      withFacultyDepartment: boolean;
      fieldDefinitions: DynamicFieldDefinition[];
    } | null;
  };
  /** Convenience flags đã resolve từ parent type */
  divideEqually: boolean;
  withFacultyDepartment: boolean;
}

export interface ResearchHoursReport {
  summary: ResearchHoursYearSummary;
  researches: ResearchHoursResearchItem[];
}
