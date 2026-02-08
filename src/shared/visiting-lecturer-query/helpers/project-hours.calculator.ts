import { ProjectLecturerHoursEntity } from 'src/database/entities/project-lecturer-hours.entity';
import { ProjectEntity } from 'src/database/entities/project.entity';
import { round2 } from 'src/shared/utils/utils';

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

  const hasSecond = !!(project.secondVisitingLecturerId || project.secondLecturerId);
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
export function calcProjectHoursForLecturer(
  project: ProjectEntity,
  lecturerId: string,
  hoursMap: ProjectLecturerHoursMap,
): number {
  if (project.firstVisitingLecturerId === lecturerId) {
    return calcFirstLecturerProjectHours(project, hoursMap);
  }
  if (project.secondVisitingLecturerId === lecturerId) {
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
): number {
  const total = projects.reduce((sum, p) => sum + calcProjectHoursForLecturer(p, lecturerId, hoursMap), 0);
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
): {
  firstVisiting: Array<ProjectEntity & { calculatedHours: number }>;
  secondVisiting: Array<ProjectEntity & { calculatedHours: number }>;
} {
  const firstVisiting: Array<ProjectEntity & { calculatedHours: number }> = [];
  const secondVisiting: Array<ProjectEntity & { calculatedHours: number }> = [];

  for (const p of projects) {
    const hours = calcProjectHoursForLecturer(p, lecturerId, hoursMap);

    if (p.firstVisitingLecturerId === lecturerId) {
      firstVisiting.push({ ...p, calculatedHours: hours });
    } else if (p.secondVisitingLecturerId === lecturerId) {
      secondVisiting.push({ ...p, calculatedHours: hours });
    }
  }

  return { firstVisiting, secondVisiting };
}
