// Main service
export { VisitingLecturerQueryService } from './visiting-lecturer-query.service';

// Types
export {
  EducationalSystemInfo,
  EducationalSystemSummary,
  LecturerBaseInfo,
  LecturerProjectsResult,
  LecturerStandardsResult,
  PaginatedResult,
  PaginationOptions,
  ProjectBatchSummary,
  ProjectItemResult,
  ProjectsQueryOptions,
  QueryFilters,
  SemesterSummary,
  StandardHoursRatio,
  StandardItemResult,
  StandardsQueryOptions,
} from './types';

// Calculator helpers (exported for testing)
export {
  calcFirstLecturerHours,
  calcSecondLecturerHours,
  calcStandardHoursForLecturer,
  calcTotalStandardHours,
  classifyStandards,
} from './helpers/standard-hours.calculator';

export {
  buildProjectLecturerHoursMap,
  calcFirstLecturerProjectHours,
  calcProjectHoursForLecturer,
  calcSecondLecturerProjectHours,
  calcTotalProjectHours,
  classifyProjects,
} from './helpers/project-hours.calculator';

export { buildMoneyLookupIndex, findMoney } from './helpers/money-lookup.helper';

export {
  buildProjectsGroupByEducationalSystem,
  buildProjectsGroupByProjectBatch,
  buildStandardsGroupByEducationalSystem,
  buildStandardsGroupBySemester,
} from './helpers/summary.builder';
