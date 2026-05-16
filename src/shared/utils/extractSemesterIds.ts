import { DataSource } from 'typeorm';
import { SemesterEntity } from 'src/database/entities/semester.entity';

export const extractSemesterIds = async (
  semesterId: string,
  dataSource: DataSource,
): Promise<{ semesterIds: string[]; semesters: SemesterEntity[] }> => {
  const repo = dataSource.getRepository(SemesterEntity);
  let semesterIds: string[] = [];
  let semesters: SemesterEntity[] = [];
  if (semesterId) {
    const semester = await repo.findOne({ where: { id: semesterId } });

    if (semester) {
      semesterIds = [semester.id];
      semesters = [semester];
    }
  }

  return { semesterIds, semesters };
};
