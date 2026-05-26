import { TeachingRole } from 'src/shared/enums/teaching-assignment.enum';
import { ProjectLecturerHoursEntity } from 'src/database/entities/project-lecturer-hours.entity';
import { round2 } from 'src/shared/utils/utils';

export function calculateProjectHours(
  projectLecturerHours: ProjectLecturerHoursEntity | null,
  countLecturers: number = 1,
  role: TeachingRole,
): number {
  if (!projectLecturerHours) return 0;

  const total = projectLecturerHours.firstLecturerHours + projectLecturerHours.secondLecturerHours;

  if (countLecturers <= 1) return round2(total);

  if (countLecturers > 2) return round2(total / countLecturers);

  return role === TeachingRole.MAIN
    ? round2(projectLecturerHours.firstLecturerHours)
    : round2(projectLecturerHours.secondLecturerHours);
}
