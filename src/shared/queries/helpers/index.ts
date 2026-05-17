// Calculators
export {
  buildProjectLecturerHoursMap,
  calcFirstLecturerHours,
  calcFirstLecturerProjectHours,
  calcProjectHours,
  calcSecondLecturerHours,
  calcSecondLecturerProjectHours,
  calcStandardHours,
  calcStartEndDate,
  calcTotalProjectHours,
  calcTotalStandardHours,
  classifyProjects,
  classifyStandards,
  getTeachingAssignment,
  getTeachingAssignmentIds,
  groupByLecturerId,
  type ProjectLecturerHoursMap,
} from './calculators';

// Money lookup
export { buildMoneyLookupIndex, findMoney, type MoneyLookupIndex } from './money-lookup.helper';

// Summary builders
export {
  buildProjectsGroupByEducationalSystem,
  buildProjectsGroupByProjectBatch,
  buildStandardsGroupByEducationalSystem,
  buildStandardsGroupBySemester,
  type SummaryBuilderContext,
} from './summary.builder';

// Data fetchers & filters
export {
  applyProjectFilters,
  applyStandardFilters,
  extractDetailInfo,
  fetchEducationalSystems,
  fetchMoneyTable,
  fetchProjectLecturerHours,
  fetchStandardHoursRatio,
} from './data-fetchers';
