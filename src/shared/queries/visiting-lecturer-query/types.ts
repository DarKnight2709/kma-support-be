import {
  BasePersonInfo,
  BaseProjectsQueryOptions,
  BaseProjectsResult,
  BaseQueryFilters,
  BaseStandardsQueryOptions,
  BaseStandardsResult,
  ProjectItemResult,
  StandardItemResult,
} from '../types';

// ===================== INPUT TYPES =====================

/**
 * Filters cho VisitingLecturer queries
 */
export interface QueryFilters extends BaseQueryFilters {
  visitingLecturerId?: string;
  withContractNumber?: boolean;
  isVisitingLecturerApproved?: boolean;
}

/**
 * Options cho standards query (extends base + thêm approval options)
 */
export interface StandardsQueryOptions extends BaseStandardsQueryOptions {
  /** Bao gồm contract numbers */
  includeContractNumbers?: boolean;
  /** Chỉ lấy giảng viên có TẤT CẢ standards đã training approved */
  onlyTrainingApproved?: boolean;
  /** Chỉ lấy giảng viên có TẤT CẢ standards đã office approved */
  onlyOfficeApproved?: boolean;
}

export interface ProjectsQueryOptions extends BaseProjectsQueryOptions {
  /** Bao gồm contract numbers */
  includeContractNumbers?: boolean;
  /** Chỉ lấy giảng viên có TẤT CẢ projects đã training approved */
  onlyTrainingApproved?: boolean;
  /** Chỉ lấy giảng viên có TẤT CẢ projects đã office approved */
  onlyOfficeApproved?: boolean;
}

// ===================== OUTPUT TYPES =====================

export interface LecturerBaseInfo extends BasePersonInfo {
  academyApproved: boolean;
  professionalRankId: string;
  professionalRank: { id: string; name: string };
}

/**
 * Kết quả cho standards query
 */
export interface LecturerStandardsResult extends LecturerBaseInfo, BaseStandardsResult {
  /** Chi tiết standards (first visiting) */
  firstVisitingStandards?: StandardItemResult[];
  /** Chi tiết standards (second visiting) */
  secondVisitingStandards?: StandardItemResult[];
}

/**
 * Kết quả cho projects query
 */
export interface LecturerProjectsResult extends LecturerBaseInfo, BaseProjectsResult {
  /** Chi tiết projects (first visiting) */
  firstVisitingProjects?: ProjectItemResult[];
  /** Chi tiết projects (second visiting) */
  secondVisitingProjects?: ProjectItemResult[];
}
