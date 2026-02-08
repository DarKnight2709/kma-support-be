import { KyHoc } from '../enums/semester.enum';

// ===================== INPUT TYPES =====================

/**
 * Filters cho User queries
 */
export interface UserQueryFilters {
  userId?: string;
  facultyDepartmentId?: string | string[];
  academicYearId?: string;
  semester?: KyHoc;
  educationalSystemId?: string;
  projectBatch?: number;
  isPublished?: boolean;
  isStandardPublished?: boolean;
  isMilitary?: boolean;
  isRetired?: boolean;
  isApproved?: boolean;
}

/**
 * Options cho query with standards
 */
export interface UserStandardsQueryOptions {
  /** Nhóm kết quả theo educational system hoặc semester */
  groupBy?: 'educationalSystem' | 'semester';
  /** Bao gồm danh sách standards chi tiết (first/second) */
  includeDetail?: boolean;
  /** Bao gồm start/end date */
  includeStartEndDate?: boolean;
  /** Bao gồm chi tiết user (email, phone, bank, ...) */
  includeDetailFields?: boolean;
  /** Bao gồm tổng số tiết chuẩn trong năm (standards + projects) */
  includeTotalHoursInYear?: boolean;
  /** Bao gồm profile file */
  includeProfileFile?: boolean;
  /** Phân trang */
  pagination?: PaginationOptions;
}

/**
 * Options cho query with projects
 */
export interface UserProjectsQueryOptions {
  /** Nhóm kết quả theo educational system hoặc project batch */
  groupBy?: 'educationalSystem' | 'projectBatch';
  /** Bao gồm danh sách projects chi tiết (first/second) */
  includeDetail?: boolean;
  /** Bao gồm start/end date */
  includeStartEndDate?: boolean;
  /** Bao gồm chi tiết user */
  includeDetailFields?: boolean;
  /** Bao gồm tổng số tiết chuẩn trong năm */
  includeTotalHoursInYear?: boolean;
  /** Bao gồm profile file */
  includeProfileFile?: boolean;
  /** Phân trang */
  pagination?: PaginationOptions;
}

export interface PaginationOptions {
  page: number;
  limit: number;
}

// ===================== INTERNAL RAW DATA TYPES =====================

/**
 * Tỷ lệ chia giờ giữa giảng viên 1 và 2
 */
export interface StandardHoursRatio {
  numerator: number;
  denominator: number;
}

// ===================== OUTPUT TYPES =====================

export interface UserBaseInfo {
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
  semester?: string;
  projectBatch?: number;
  // Detail fields (populated when includeDetailFields = true)
  email?: string;
  phone?: string;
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
  semester: string;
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
  projectBatch: number;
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
}

export interface EducationalSystemSummary {
  educationalSystemId: string;
  educationLevels: string;
  tuitions: string;
  countLecturer: number;
  studentCategory: string;
  totalStandardHours: number;
  money: number;
  totalMoney: number;
  allOfficeApproved: boolean;
}

export interface SemesterSummary {
  semester: string;
  totalStandardHours: number;
  totalMoney: number;
  educationalSystems: EducationalSystemSummary[];
}

export interface ProjectBatchSummary {
  projectBatch: number;
  totalProjectHours: number;
  totalMoney: number;
  educationalSystems: EducationalSystemSummary[];
}

/**
 * Kết quả cho standards query
 */
export interface UserStandardsResult extends UserBaseInfo {
  totalStandardHours: number;
  totalStandardHoursInYear?: number;
  startDate?: Date | null;
  endDate?: Date | null;
  /** Summary nhóm theo educational system */
  educationalSystems?: EducationalSystemSummary[];
  /** Summary nhóm theo semester */
  standardsBySemester?: SemesterSummary[];
  /** Chi tiết standards (first lecturer) */
  firstLecturerStandards?: StandardItemResult[];
  /** Chi tiết standards (second lecturer) */
  secondLecturerStandards?: StandardItemResult[];
}

/**
 * Kết quả cho projects query
 */
export interface UserProjectsResult extends UserBaseInfo {
  totalProjectHours: number;
  totalStandardHoursInYear?: number;
  startDate?: Date | null;
  endDate?: Date | null;
  /** Summary nhóm theo educational system */
  educationalSystems?: EducationalSystemSummary[];
  /** Summary nhóm theo project batch */
  projectsByBatch?: ProjectBatchSummary[];
  /** Chi tiết projects (first lecturer) */
  firstLecturerProjects?: ProjectItemResult[];
  /** Chi tiết projects (second lecturer) */
  secondLecturerProjects?: ProjectItemResult[];
}

/**
 * Kết quả có phân trang
 */
export interface PaginatedResult<T> {
  data: T[];
  total: number;
}
