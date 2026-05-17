import { ProjectLecturerHoursEntity } from 'src/database/entities/project-lecturer-hours.entity';
import { ProjectEntity } from 'src/database/entities/project.entity';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { TeachingAssignmentsEntity } from 'src/database/entities/teaching-assignments.entity';
import { TeachingRole } from 'src/shared/enums/teaching-assignment.enum';
import { round2 } from 'src/shared/utils/utils';
import { LecturerMode, StandardHoursRatio } from '../types';

// ===================== PROJECT HOURS CALCULATOR =====================

/**
 * Map từ educationalSystemId -> ProjectLecturerHours
 */
export type ProjectLecturerHoursMap = Map<string, ProjectLecturerHoursEntity>;

/**
 * Build map từ danh sách ProjectLecturerHoursEntity
 */
export function buildProjectLecturerHoursMap(items: ProjectLecturerHoursEntity[]): ProjectLecturerHoursMap {
  const map = new Map<string, ProjectLecturerHoursEntity>();
  for (const item of items) {
    map.set(item.educationalSystemId, item);
  }
  return map;
}

function assignmentMatches(assignment: TeachingAssignmentsEntity, lecturerId: string, mode: LecturerMode): boolean {
  return mode === 'USER' ? assignment.lecturerId === lecturerId : assignment.visitingLecturerId === lecturerId;
}

function hasLecturer(assignment?: TeachingAssignmentsEntity): boolean {
  return !!(assignment?.lecturerId || assignment?.visitingLecturerId);
}

export function getTeachingAssignment(
  item: Pick<ProjectEntity | StandardEntity, 'teachingAssignments'>,
  role: TeachingRole,
): TeachingAssignmentsEntity | undefined {
  return item.teachingAssignments?.find((assignment) => assignment.role === role && hasLecturer(assignment));
}

export function getTeachingAssignmentIds(
  item: Pick<ProjectEntity | StandardEntity, 'teachingAssignments'>,
  mode: LecturerMode,
): string[] {
  return (
    item.teachingAssignments
      ?.map((assignment) => (mode === 'USER' ? assignment.lecturerId : assignment.visitingLecturerId))
      .filter((id): id is string => !!id) ?? []
  );
}

export function hasTeachingAssignmentFor(
  item: Pick<ProjectEntity | StandardEntity, 'teachingAssignments'>,
  lecturerId: string,
  role: TeachingRole,
  mode: LecturerMode,
): boolean {
  const assignment = getTeachingAssignment(item, role);
  return assignment ? assignmentMatches(assignment, lecturerId, mode) : false;
}

/**
 * Tính số tiết cho first lecturer trong 1 project
 *
 * Logic:
 * - Nếu có giảng viên phụ: first_lecturer_hours
 * - Nếu không có giảng viên phụ: first_lecturer_hours + second_lecturer_hours
 */
export function calcFirstLecturerProjectHours(project: ProjectEntity, hoursMap: ProjectLecturerHoursMap): number {
  const plh = project.educationalSystemId ? hoursMap.get(project.educationalSystemId) : undefined;
  if (!plh) return 0;

  const hasSecond = !!getTeachingAssignment(project, TeachingRole.ASSISTANT);
  if (hasSecond) {
    return round2(Number(plh.firstLecturerHours) || 0);
  }
  return round2((Number(plh.firstLecturerHours) || 0) + (Number(plh.secondLecturerHours) || 0));
}

/**
 * Tính số tiết cho second lecturer trong 1 project
 */
export function calcSecondLecturerProjectHours(project: ProjectEntity, hoursMap: ProjectLecturerHoursMap): number {
  const plh = project.educationalSystemId ? hoursMap.get(project.educationalSystemId) : undefined;
  if (!plh) return 0;
  return round2(Number(plh.secondLecturerHours) || 0);
}

/**
 * Tính số tiết cho 1 project record dựa trên vai trò của lecturer
 */
export function calcProjectHours(
  project: ProjectEntity,
  lecturerId: string,
  hoursMap: ProjectLecturerHoursMap,
  mode: LecturerMode,
): number {
  const isFirstLecturer = hasTeachingAssignmentFor(project, lecturerId, TeachingRole.MAIN, mode);
  const isSecondLecturer = hasTeachingAssignmentFor(project, lecturerId, TeachingRole.ASSISTANT, mode);

  if (isFirstLecturer) {
    return calcFirstLecturerProjectHours(project, hoursMap);
  }

  if (isSecondLecturer) {
    return calcSecondLecturerProjectHours(project, hoursMap);
  }

  return 0;
}

/**
 * Tính tổng số tiết project từ danh sách projects cho 1 lecturer
 */
export function calcTotalProjectHours(
  projects: ProjectEntity[],
  lecturerId: string,
  hoursMap: ProjectLecturerHoursMap,
  mode: LecturerMode,
): number {
  const total = projects.reduce((sum, p) => sum + calcProjectHours(p, lecturerId, hoursMap, mode), 0);
  return round2(total);
}

/**
 * Phân loại projects thành first/second cho 1 lecturer,
 * đồng thời tính hours cho từng record
 */
export function classifyProjects(
  projects: ProjectEntity[],
  lecturerId: string,
  hoursMap: ProjectLecturerHoursMap,
  mode: LecturerMode,
): {
  firstLecturer: Array<ProjectEntity & { calculatedHours: number }>;
  secondLecturer: Array<ProjectEntity & { calculatedHours: number }>;
} {
  const firstLecturer: Array<ProjectEntity & { calculatedHours: number }> = [];
  const secondLecturer: Array<ProjectEntity & { calculatedHours: number }> = [];

  for (const p of projects) {
    const hours = calcProjectHours(p, lecturerId, hoursMap, mode);

    const isFirst = hasTeachingAssignmentFor(p, lecturerId, TeachingRole.MAIN, mode);
    const isSecond = hasTeachingAssignmentFor(p, lecturerId, TeachingRole.ASSISTANT, mode);

    if (isFirst) {
      firstLecturer.push({ ...p, calculatedHours: hours });
    } else if (isSecond) {
      secondLecturer.push({ ...p, calculatedHours: hours });
    }
  }

  return { firstLecturer, secondLecturer };
}

// ===================== STANDARD HOURS CALCULATOR =====================

/**
 * Tính số tiết quy chuẩn cho giảng viên chính (first lecturer)
 *
 * Logic:
 * - Nếu có giảng viên phụ: hours * (numerator / (numerator + denominator))
 * - Nếu không có giảng viên phụ: hours nguyên
 */
export function calcFirstLecturerHours(
  standardHours: number,
  hasSecondLecturer: boolean,
  ratio: StandardHoursRatio,
): number {
  if (!hasSecondLecturer) {
    return round2(standardHours);
  }
  const total = ratio.numerator + ratio.denominator;
  if (total === 0) return 0;
  return round2(standardHours * (ratio.numerator / total));
}

/**
 * Tính số tiết quy chuẩn cho giảng viên phụ (second lecturer)
 *
 * Logic: hours - firstLecturerPortion
 */
export function calcSecondLecturerHours(standardHours: number, ratio: StandardHoursRatio): number {
  const firstPortion = calcFirstLecturerHours(standardHours, true, ratio);
  return round2(standardHours - firstPortion);
}

/**
 * Tính số tiết quy chuẩn cho 1 standard record dựa trên vai trò của lecturer
 */
export function calcStandardHours(
  standard: StandardEntity,
  lecturerId: string,
  ratio: StandardHoursRatio,
  mode: LecturerMode,
): number {
  const hours = Number(standard.standardHours) || 0;

  const isFirstLecturer = hasTeachingAssignmentFor(standard, lecturerId, TeachingRole.MAIN, mode);
  const isSecondLecturer = hasTeachingAssignmentFor(standard, lecturerId, TeachingRole.ASSISTANT, mode);

  if (isFirstLecturer) {
    const hasSecond = !!getTeachingAssignment(standard, TeachingRole.ASSISTANT);
    return calcFirstLecturerHours(hours, hasSecond, ratio);
  }

  if (isSecondLecturer) {
    return calcSecondLecturerHours(hours, ratio);
  }

  return 0;
}

/**
 * Tính tổng số tiết quy chuẩn từ danh sách standards cho 1 lecturer
 */
export function calcTotalStandardHours(
  standards: StandardEntity[],
  lecturerId: string,
  ratio: StandardHoursRatio,
  mode: LecturerMode,
): number {
  const total = standards.reduce((sum, s) => sum + calcStandardHours(s, lecturerId, ratio, mode), 0);
  return round2(total);
}

/**
 * Phân loại standards thành first/second cho 1 lecturer,
 * đồng thời tính standardHours cho từng record
 */
export function classifyStandards(
  standards: StandardEntity[],
  lecturerId: string,
  ratio: StandardHoursRatio,
  mode: LecturerMode,
): {
  firstLecturer: Array<StandardEntity & { calculatedHours: number }>;
  secondLecturer: Array<StandardEntity & { calculatedHours: number }>;
} {
  const firstLecturer: Array<StandardEntity & { calculatedHours: number }> = [];
  const secondLecturer: Array<StandardEntity & { calculatedHours: number }> = [];

  for (const s of standards) {
    const hours = calcStandardHours(s, lecturerId, ratio, mode);

    const isFirst = hasTeachingAssignmentFor(s, lecturerId, TeachingRole.MAIN, mode);
    const isSecond = hasTeachingAssignmentFor(s, lecturerId, TeachingRole.ASSISTANT, mode);

    if (isFirst) {
      firstLecturer.push({ ...s, calculatedHours: hours });
    } else if (isSecond) {
      secondLecturer.push({ ...s, calculatedHours: hours });
    }
  }

  return { firstLecturer, secondLecturer };
}

// ==================== UTILITY HELPERS ====================

/**
 * Nhóm items theo lecturerId (1 item có thể thuộc nhiều lecturers)
 */
export function groupByLecturerId<T>(items: T[], getIds: (item: T) => (string | null | undefined)[]): Map<string, T[]> {
  const map = new Map<string, T[]>();

  for (const item of items) {
    const ids = getIds(item).filter((id): id is string => !!id);
    for (const id of ids) {
      if (!map.has(id)) {
        map.set(id, []);
      }
      map.get(id)!.push(item);
    }
  }

  return map;
}

/**
 * Tính min start date và max end date từ danh sách items có startDate/endDate
 */
export function calcStartEndDate(items: Array<{ startDate?: Date | null; endDate?: Date | null }>): {
  startDate: Date | null;
  endDate: Date | null;
} {
  let minStart: Date | null = null;
  let maxEnd: Date | null = null;

  for (const item of items) {
    if (item.startDate) {
      const d = new Date(item.startDate);
      if (!minStart || d < minStart) minStart = d;
    }
    if (item.endDate) {
      const d = new Date(item.endDate);
      if (!maxEnd || d > maxEnd) maxEnd = d;
    }
  }

  return { startDate: minStart, endDate: maxEnd };
}
