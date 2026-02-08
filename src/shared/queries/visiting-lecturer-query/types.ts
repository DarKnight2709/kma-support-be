import { KyHoc } from '../enums/semester.enum';

// ===================== INPUT TYPES =====================

/**
 * Filters cho VisitingLecturer queries
 */
export interface QueryFilters {
  visitingLecturerId?: string;
  facultyDepartmentId?: string | string[];
  academicYearId?: string;
  semester?: KyHoc;
  educationalSystemId?: string;
  withContractNumber?: boolean;
  projectBatch?: number;
  isPublished?: boolean;
  isStandardPublished?: boolean;
  isMilitary?: boolean;
  isRetired?: boolean;
  isApproved?: boolean;
  isVisitingLecturerApproved?: boolean;
}

/**
 * Options cho query methods
 */
export interface StandardsQueryOptions {
  /** Nhóm kết quả theo educational system hoặc semester */
  groupBy?: 'educationalSystem' | 'semester';
  /** Bao gồm danh sách standards chi tiết (first/second) */
  includeDetail?: boolean;
  /** Bao gồm contract numbers */
  includeContractNumbers?: boolean;
  /** Bao gồm start/end date */
  includeStartEndDate?: boolean;
  /** Chỉ lấy giảng viên có TẤT CẢ standards đã training approved */
  onlyTrainingApproved?: boolean;
  /** Chỉ lấy giảng viên có TẤT CẢ standards đã office approved */
  onlyOfficeApproved?: boolean;
  /** Bao gồm chi tiết giảng viên (email, phone, bank, ...) */
  includeDetailFields?: boolean;
  /** Bao gồm tổng số tiết chuẩn trong năm (standards + projects) */
  includeTotalHoursInYear?: boolean;
  /** Bao gồm profile file */
  includeProfileFile?: boolean;
  /** Phân trang */
  pagination?: PaginationOptions;
}

export interface ProjectsQueryOptions {
  /** Nhóm kết quả theo educational system hoặc project batch */
  groupBy?: 'educationalSystem' | 'projectBatch';
  /** Bao gồm danh sách projects chi tiết (first/second) */
  includeDetail?: boolean;
  /** Bao gồm contract numbers */
  includeContractNumbers?: boolean;
  /** Bao gồm start/end date */
  includeStartEndDate?: boolean;
  /** Chỉ lấy giảng viên có TẤT CẢ projects đã training approved */
  onlyTrainingApproved?: boolean;
  /** Chỉ lấy giảng viên có TẤT CẢ projects đã office approved */
  onlyOfficeApproved?: boolean;
  /** Bao gồm chi tiết giảng viên */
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

/**
 * Thông tin money tra cứu từ bảng lecture_invitation_money
 */
export interface MoneyLookupEntry {
  educationalSystemId: string;
  academicCredentialId: string;
  professionalRankId: string | null;
  salaryCoefficientAbove: number;
  money: number;
}

// ===================== OUTPUT TYPES =====================

export interface LecturerBaseInfo {
  id: string;
  fullName: string;
  code: string;
  gender: string;
  areTeaching: boolean;
  salaryCoefficient: number;
  academyApproved: boolean;
  facultyDepartmentId: string;
  academicCredentialId: string;
  professionalRankId: string;
  facultyDepartment: { id: string; name: string; code: string };
  academicCredential: { id: string; name: string };
  professionalRank: { id: string; name: string };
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
  totalMoney: number;
  allOfficeApproved: boolean;
  contractForm?: any;
  contractNumber?: number;
  liquidationNumber?: number;
  firstCharacter?: string;
  lastCharacter?: string;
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
export interface LecturerStandardsResult extends LecturerBaseInfo {
  totalStandardHours: number;
  totalStandardHoursInYear?: number;
  startDate?: Date | null;
  endDate?: Date | null;
  /** Summary nhóm theo educational system */
  educationalSystems?: EducationalSystemSummary[];
  /** Summary nhóm theo semester */
  standardsBySemester?: SemesterSummary[];
  /** Chi tiết standards (first visiting) */
  firstVisitingStandards?: StandardItemResult[];
  /** Chi tiết standards (second visiting) */
  secondVisitingStandards?: StandardItemResult[];
}

/**
 * Kết quả cho projects query
 */
export interface LecturerProjectsResult extends LecturerBaseInfo {
  totalProjectHours: number;
  totalStandardHoursInYear?: number;
  startDate?: Date | null;
  endDate?: Date | null;
  /** Summary nhóm theo educational system */
  educationalSystems?: EducationalSystemSummary[];
  /** Summary nhóm theo project batch */
  projectsByBatch?: ProjectBatchSummary[];
  /** Chi tiết projects (first visiting) */
  firstVisitingProjects?: ProjectItemResult[];
  /** Chi tiết projects (second visiting) */
  secondVisitingProjects?: ProjectItemResult[];
}

/**
 * Kết quả có phân trang
 */
export interface PaginatedResult<T> {
  data: T[];
  total: number;
}
