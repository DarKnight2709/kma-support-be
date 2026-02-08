// Main service
export { UserQueryService } from './user-query.service';

// Types
export {
  EducationalSystemInfo,
  EducationalSystemSummary,
  PaginatedResult,
  PaginationOptions,
  ProjectBatchSummary,
  ProjectItemResult,
  SemesterSummary,
  StandardHoursRatio,
  StandardItemResult,
  UserBaseInfo,
  UserProjectsQueryOptions,
  UserProjectsResult,
  UserQueryFilters,
  UserStandardsQueryOptions,
  UserStandardsResult,
} from './types';

// Calculator helpers (exported for testing)
export {
  calcFirstLecturerHours,
  calcSecondLecturerHours,
  calcStandardHoursForUser,
  calcTotalStandardHours,
  classifyStandards,
} from './helpers/standard-hours.calculator';

export {
  buildProjectLecturerHoursMap,
  calcFirstLecturerProjectHours,
  calcProjectHoursForUser,
  calcSecondLecturerProjectHours,
  calcTotalProjectHours,
  classifyProjects,
} from './helpers/project-hours.calculator';

export {
  buildProjectsGroupByEducationalSystem,
  buildProjectsGroupByProjectBatch,
  buildStandardsGroupByEducationalSystem,
  buildStandardsGroupBySemester,
} from './helpers/summary.builder';
