// ===================== COMMON INPUT TYPES ====================

import { FileUploadResponseDto } from 'src/modules/files/files.dto';

/**
 * Tỷ lệ chia giờ giữa giảng viên 1 và 2
 */
export interface StandardHoursRatio {
  numerator: number;
  denominator: number;
}

/**
 * Mode xác định dùng trường nào trên StandardEntity/ProjectEntity
 * - 'USER': firstLecturerId / secondLecturerId
 * - 'VISITING': firstVisitingLecturerId / secondVisitingLecturerId
 */
export type LecturerMode = 'USER' | 'VISITING';

/**
 * Base filters cho queries
 */
export interface BaseQueryFilters {
  facultyDepartmentId?: string | string[];
  academicYearId?: string;
  semesterId?: string | string[];
  educationalSystemId?: string;
  projectBatchId?: string;
  isProjectPublished?: boolean;
  isStandardPublished?: boolean;
  isMilitary?: boolean;
  isRetired?: boolean;
  isApproved?: boolean;
}

/**
 * Base options cho query methods
 */
export interface BaseQueryOptions {
  /** Bao gồm start/end date */
  includeStartEndDate?: boolean;
  /** Bao gồm chi tiết (email, phone, bank, ...) */
  includeDetailFields?: boolean;
  /** Bao gồm tổng số tiết chuẩn trong năm (standards + projects) */
  includeTotalHoursInYear?: boolean;
  /** Bao gồm profile file */
  includeProfileFile?: boolean;
}

/**
 * Base options cho standards query
 */
export interface BaseStandardsQueryOptions extends BaseQueryOptions {
  /** Nhóm kết quả theo educational system hoặc semester */
  groupBy?: 'educationalSystem' | 'semester';
  /** Bao gồm danh sách standards chi tiết (first/second) */
  includeDetail?: boolean;
}

/**
 * Base options cho projects query
 */
export interface BaseProjectsQueryOptions extends BaseQueryOptions {
  /** Nhóm kết quả theo educational system hoặc project batch */
  groupBy?: 'educationalSystem' | 'projectBatch';
  /** Bao gồm danh sách projects chi tiết (first/second) */
  includeDetail?: boolean;
}

// ===================== COMMON OUTPUT TYPES =====================

/**
 * Base info chung cho lecturer/user
 */
export interface BasePersonInfo {
  id: string;
  fullName: string;
  code: string;
  gender: string;
  areTeaching: boolean;
  salaryCoefficient: number;
  facultyDepartmentId: string;
  academicCredentialId: string;
  facultyDepartment: { id: string; name: string; code: string };
  academicCredential: { id: string; name: string };
  academicYear?: { id: string; yearCode: string };
  semester?: { id: string; name: string };
  projectBatch?: { id: string; name: string };
  // Detail fields (populated when includeDetailFields = true)
  email?: string;
  phone?: string;
  academyCode?: string;
  citizenIdBack?: FileUploadResponseDto;
  citizenIdFront?: FileUploadResponseDto;
  workPlace?: string;
  citizenId?: string;
  citizenIdAddress?: string;
  currentAddress?: string;
  position?: string;
  bankAccount?: string;
  bankName?: string;
  bankBranch?: string;
  taxCode?: string;
  citizenIdIssueDate?: Date;
  citizenIdIssuePlace?: string;
  profileFile?: any;
}

export interface StandardItemResult {
  id: string;
  className: string;
  standardHours: number;
  semester: { id: string; name: string };
  startDate: Date | null;
  endDate: Date | null;
  academicYear: { id: string; yearCode: string };
  course: { id: string; courseCode: string; courseName: string; credits: number };
  facultyDepartment: { id: string; name: string; code: string };
  educationalSystem: EducationalSystemInfo;
}

export interface ProjectItemResult {
  id: string;
  topicName: string;
  studentName: string;
  studentCode: string;
  startDate: Date;
  endDate: Date;
  standardHours: number;
  projectBatch: { id: string; name: string };
  academicYear: { id: string; yearCode: string };
  facultyDepartment: { id: string; name: string; code: string };
  educationalSystem: EducationalSystemInfo;
}

export interface EducationalSystemInfo {
  id: string;
  educationLevels: string;
  tuitions: string;
  countLecturer: number;
  studentCategory: string;
  money: number;
  contractForm?: any;
  contractNumber?: number;
  liquidationNumber?: number;
  firstCharacter?: string;
  lastCharacter?: string;
}

export interface EducationalSystemSummary {
  educationalSystemId: string;
  educationLevels: string;
  tuitions: string;
  countLecturer: number;
  studentCategory: string;
  totalStandardHours: number;
  money: number;
  gross: number;
  net: number;
  tax: number;
  allOfficeApproved: boolean;
  contractForm?: any;
  contractNumber?: number;
  liquidationNumber?: number;
  firstCharacter?: string;
  lastCharacter?: string;
}

export interface SemesterSummary {
  semesterId: string;
  semesterName: string;
  totalStandardHours: number;
  totalGross: number;
  totalTax: number;
  totalNet: number;
  educationalSystems: EducationalSystemSummary[];
}

export interface ProjectBatchSummary {
  projectBatchId: string;
  projectBatchName: string;
  totalProjectHours: number;
  totalGross: number;
  totalTax: number;
  totalNet: number;
  educationalSystems: EducationalSystemSummary[];
}

/**
 * Base result cho standards
 */
export interface BaseStandardsResult {
  totalStandardHours: number;
  totalStandardHoursInYear?: number;
  startDate?: Date | null;
  endDate?: Date | null;
  educationalSystem?: EducationalSystemSummary;
  standardsBySemester?: SemesterSummary;
}

/**
 * Base result cho projects
 */
export interface BaseProjectsResult {
  totalProjectHours: number;
  totalStandardHoursInYear?: number;
  startDate?: Date | null;
  endDate?: Date | null;
  educationalSystem?: EducationalSystemSummary;
  projectsByBatch?: ProjectBatchSummary;
}

/**
 * Generic Result wrapper
 */
export interface Result<T> {
  data: T[];
  total: number;
}
