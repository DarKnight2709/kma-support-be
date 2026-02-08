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
 * Filters cho User queries
 */
export interface UserQueryFilters extends BaseQueryFilters {
  userId?: string;
}

/**
 * Options cho query with standards
 */
export interface UserStandardsQueryOptions extends BaseStandardsQueryOptions {}

/**
 * Options cho query with projects
 */
export interface UserProjectsQueryOptions extends BaseProjectsQueryOptions {}

// ===================== OUTPUT TYPES =====================

export interface UserBaseInfo extends BasePersonInfo {}

/**
 * Kết quả cho standards query
 */
export interface UserStandardsResult extends UserBaseInfo, BaseStandardsResult {
  /** Chi tiết standards (first lecturer) */
  firstLecturerStandards?: StandardItemResult[];
  /** Chi tiết standards (second lecturer) */
  secondLecturerStandards?: StandardItemResult[];
}

/**
 * Kết quả cho projects query
 */
export interface UserProjectsResult extends UserBaseInfo, BaseProjectsResult {
  /** Chi tiết projects (first lecturer) */
  firstLecturerProjects?: ProjectItemResult[];
  /** Chi tiết projects (second lecturer) */
  secondLecturerProjects?: ProjectItemResult[];
}
