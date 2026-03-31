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
      if (semester.level === 0) {
        // Nếu là kì học cha, lấy tất cả con của nó
        const sem = await repo.findBy({ parentId: semesterId });
        semesterIds = [semester, ...sem].map((s) => s.id);
        semesters = [semester, ...sem];
      } else {
        // Nếu là kì học con, chỉ lấy chính nó
        semesterIds = [semester.id];
        semesters = [semester];
      }
    }
  }

  return { semesterIds, semesters };
};
