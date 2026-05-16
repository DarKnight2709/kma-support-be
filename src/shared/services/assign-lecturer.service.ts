import { Injectable } from '@nestjs/common';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { UserEntity } from 'src/database/entities/user.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { DataSource } from 'typeorm';

export type LecturerAssignment = {
  isVisitingLecturer: boolean; // Nếu true thì visitingLecturer có giá trị, ngược lại lecturer có giá trị
  lecturer: UserEntity | null;
  visitingLecturer: VisitingLecturerEntity | null;
};

export type AssignLecturersResult = {
  // Giảng viên thứ nhất
  isFirstVisitingLecturer: boolean; // Nếu true thì firstVisitingLecturer có giá trị, ngược lại firstLecturer có giá trị
  firstLecturer: UserEntity | null;
  firstVisitingLecturer: VisitingLecturerEntity | null;
  firstFacultyDepartmentId: string | null;

  // Giảng viên thứ hai
  isSecondVisitingLecturer: boolean; // Nếu true thì secondVisitingLecturer có giá trị, ngược lại secondLecturer có giá trị
  secondLecturer: UserEntity | null;
  secondVisitingLecturer: VisitingLecturerEntity | null;
  secondFacultyDepartmentId: string | null;
};

type ParsedLecturer = {
  name: string;
  isVisiting: boolean;
};

type LecturerMatchMaps = {
  users: Map<string, UserEntity>;
  visitingLecturers: Map<string, VisitingLecturerEntity>;
};

type LecturerSimilarityRow = {
  keyword: string;
  is_visiting_lecturer: boolean;
  id: string;
  full_name: string;
  faculty_department_id: string;
};

const EMPTY_ASSIGN_RESULT: Readonly<AssignLecturersResult> = Object.freeze({
  isFirstVisitingLecturer: false,
  firstLecturer: null,
  firstVisitingLecturer: null,
  firstFacultyDepartmentId: null,
  isSecondVisitingLecturer: false,
  secondLecturer: null,
  secondVisitingLecturer: null,
  secondFacultyDepartmentId: null,
});

const EMPTY_LECTURER_ASSIGNMENT: Readonly<LecturerAssignment> = Object.freeze({
  isVisitingLecturer: false,
  lecturer: null,
  visitingLecturer: null,
});

const ACADEMIC_TITLE_PATTERN =
  /^(GS\.TS\.|PGS\.TS\.|GS\.|PGS\.|TS\.|ThS\.|CN\.|KS\.|BS\.|BSCKII\.|BSCKI\.|Ths\.|Ts\.|Gs\.|Pgs\.)\s*/i;

// Tách ra ngoài để tránh compile lại regex mỗi lần gọi hàm
const NUMBER_PREFIX_PATTERN = /^\d+[.)]\s*/;
const NORMALIZE_TRIM_PATTERN = /^[,.\s]+|[,.\s]+$/g;
const WHITESPACE_PATTERN = /\s+/g;

/**
 * Gán giảng viên vào first và second
 * Logic:
 * - Nếu lecturerName = "Giảng viên mời" → isFirstVisitingLecturer = true
 * - Nếu hệ đào tạo có countLecturer = 2 → Cho phép 2 giảng viên
 * - Nếu hệ đào tạo có countLecturer khác 2 → Chỉ lấy giảng viên đầu tiên
 */
@Injectable()
export class AssignLecturerService {
  private readonly lecturerSimilarityThreshold = 0.85; // Ngưỡng similarity để coi là match, có thể điều chỉnh sau khi thử nghiệm thực tế

  constructor(private readonly dataSource: DataSource) {}

  async assign(
    data: {
      lecturerName: string | undefined;
      educationalSystem?: EducationalSystemEntity;
      allowTwoLecturersOverride?: boolean;
    }[],
  ) {
    const parsedLecturersByOriginalName = new Map<string, ParsedLecturer[]>();
    const keywords = new Set<string>();

    for (const item of data) {
      const lecturerName = item.lecturerName || '';
      const parsedLecturers = this.parseLecturerNames(lecturerName);

      parsedLecturersByOriginalName.set(lecturerName, parsedLecturers);
      parsedLecturers.forEach((lecturer) => keywords.add(lecturer.name));
    }

    const lecturerMatches = await this.findLecturerMatchesBySimilarity([...keywords]);

    const results: Map<string, ReturnType<typeof this.assignLecturers>> = new Map();

    data.forEach((item) => {
      const instructorInfo = this.assignLecturers(
        item.lecturerName,
        parsedLecturersByOriginalName.get(item.lecturerName || '') || [],
        lecturerMatches,
        item.educationalSystem,
        item.allowTwoLecturersOverride,
      );
      results.set(item.lecturerName || '', instructorInfo);
    });

    return results;
  }

  private resolveLecturer(name: string, isVisiting: boolean, lecturerMatches: LecturerMatchMaps): LecturerAssignment {
    // Ưu tiên đúng loại, fallback sang loại còn lại
    if (isVisiting) {
      const visitingLecturer = lecturerMatches.visitingLecturers.get(name);
      if (visitingLecturer) return { ...EMPTY_LECTURER_ASSIGNMENT, visitingLecturer, isVisitingLecturer: true };

      const user = lecturerMatches.users.get(name);
      if (user) return { ...EMPTY_LECTURER_ASSIGNMENT, lecturer: user };
    } else {
      const user = lecturerMatches.users.get(name);
      if (user) return { ...EMPTY_LECTURER_ASSIGNMENT, lecturer: user };

      const visitingLecturer = lecturerMatches.visitingLecturers.get(name);
      if (visitingLecturer) return { ...EMPTY_LECTURER_ASSIGNMENT, visitingLecturer, isVisitingLecturer: true };
    }

    return { ...EMPTY_LECTURER_ASSIGNMENT };
  }

  private assignLecturers(
    lecturerName: string | undefined,
    lecturers: ParsedLecturer[],
    lecturerMatches: LecturerMatchMaps,
    educationalSystem?: EducationalSystemEntity,
    allowTwoLecturersOverride?: boolean,
  ): AssignLecturersResult {
    // Trường hợp đặc biệt: "Giảng viên mời"
    if (lecturerName?.trim().toLowerCase() === 'giảng viên mời') {
      return { ...EMPTY_ASSIGN_RESULT, isFirstVisitingLecturer: true, isSecondVisitingLecturer: true };
    }

    if (!lecturerName?.trim() || lecturers.length === 0) {
      return { ...EMPTY_ASSIGN_RESULT };
    }

    const allowTwoLecturers = allowTwoLecturersOverride ?? educationalSystem?.countLecturer === 2;
    const first = this.resolveLecturer(lecturers[0].name, lecturers[0].isVisiting, lecturerMatches);

    const result: AssignLecturersResult = {
      ...EMPTY_ASSIGN_RESULT,
      firstLecturer: first.lecturer,
      firstVisitingLecturer: first.visitingLecturer,
      isFirstVisitingLecturer: first.isVisitingLecturer,
      firstFacultyDepartmentId: first.isVisitingLecturer
        ? (first.visitingLecturer?.facultyDepartmentId ?? null)
        : (first.lecturer?.facultyDepartmentId ?? null),
    };

    if (allowTwoLecturers && lecturers.length > 1) {
      const second = this.resolveLecturer(lecturers[1].name, lecturers[1].isVisiting, lecturerMatches);
      result.secondLecturer = second.lecturer;
      result.secondVisitingLecturer = second.visitingLecturer;
      result.isSecondVisitingLecturer = second.isVisitingLecturer;
      result.secondFacultyDepartmentId = second.isVisitingLecturer
        ? (second.visitingLecturer?.facultyDepartmentId ?? null)
        : (second.lecturer?.facultyDepartmentId ?? null);
    }

    return result;
  }

  /**
   * Normalize tên giảng viên: loại bỏ dấu thừa, khoảng trắng thừa
   * VD: " Nguyễn Văn A, " => "Nguyễn Văn A"
   */
  private normalizeLecturerName(name: string): string {
    if (!name) return name;
    return name.trim().replace(NORMALIZE_TRIM_PATTERN, '').replace(WHITESPACE_PATTERN, ' ');
  }

  /**
   * Parse tên giảng viên từ chuỗi lecturerName
   * Có thể có 1 hoặc 2 giảng viên, cách nhau bằng dấu ; hoặc ,
   * Nếu kết thúc bằng "(GVM)" thì là giảng viên mời
   * Loại bỏ học hàm/học vị (TS., GS.TS., PGS.TS., ThS., ...) trước khi trả về
   * Normalize tên (loại bỏ dấu thừa, khoảng trắng thừa)
   */
  private parseLecturerNames(lecturerName: string): ParsedLecturer[] {
    if (!lecturerName?.trim()) return [];

    // Tách bởi dấu ; , + (dấu + trong character class là literal)
    const parts = lecturerName.split(/[;,+]/);
    const result: ParsedLecturer[] = [];

    for (const part of parts) {
      const trimmed = part.trim();
      if (!trimmed || trimmed.toLowerCase() === 'giảng viên mời') continue;

      const isVisiting = trimmed.endsWith('(GVM)');
      let name = isVisiting ? trimmed.slice(0, -5).trim() : trimmed;

      name = this.removeNumberPrefix(name);
      name = this.removeAcademicTitles(name);
      name = this.normalizeLecturerName(name);

      if (name) result.push({ name, isVisiting });
    }

    return result;
  }

  /**
   * Loại bỏ số thứ tự ở đầu tên
   * VD: "1. Nguyễn Văn A" => "Nguyễn Văn A"
   *     "10. Trần Thị B" => "Trần Thị B"
   *     "1) Lê Văn C" => "Lê Văn C"
   */
  private removeNumberPrefix(name: string): string {
    return name ? name.replace(NUMBER_PREFIX_PATTERN, '').trim() : name;
  }

  /**
   * Loại bỏ học hàm/học vị khỏi tên giảng viên
   * VD: "TS. Nguyễn Văn A" => "Nguyễn Văn A"
   *     "GS.TS. Trần Thị B" => "Trần Thị B"
   */
  private removeAcademicTitles(name: string): string {
    if (!name) return name;

    let cleaned = name;
    // Giới hạn 10 iteration để tránh vòng lặp vô hạn nếu regex có vấn đề
    for (let i = 0; i < 10; i++) {
      const next = cleaned.replace(ACADEMIC_TITLE_PATTERN, '').trim();
      if (next === cleaned) break;
      cleaned = next;
    }

    return cleaned;
  }

  private async findLecturerMatchesBySimilarity(keywords: string[]): Promise<LecturerMatchMaps> {
    const uniqueKeywords = [...new Set(keywords.map((keyword) => this.normalizeLecturerName(keyword)).filter(Boolean))];

    if (uniqueKeywords.length === 0) {
      return {
        users: new Map(),
        visitingLecturers: new Map(),
      };
    }

    const sql = `
        WITH input AS (
            SELECT
                keyword,
                immutable_unaccent(lower(trim(keyword))) AS normalized_keyword
            FROM unnest($1::text[]) AS t(keyword)
            WHERE trim(keyword) <> ''
        ),
             candidates AS (SELECT i.keyword,
                                   FALSE   AS is_visiting_lecturer,
                                   u.id,
                                   u.full_name,
                                   u.faculty_department_id,
                                   similarity(
                                           immutable_unaccent(lower(trim(u.full_name))),
                                           i.normalized_keyword
                                   )       AS score,
                                   CASE
                                       WHEN immutable_unaccent(lower(trim(u.full_name))) = i.normalized_keyword THEN 1
                                       ELSE 0
                                       END AS exact_score
                            FROM input i
                                     JOIN tbl_users u
                                          ON (
                                              immutable_unaccent(lower(trim(u.full_name))) % i.normalized_keyword
                                                  OR immutable_unaccent(lower(trim(u.full_name))) ILIKE
                                                     '%' || i.normalized_keyword || '%'
                                                  OR immutable_unaccent(lower(trim(u.full_name))) = i.normalized_keyword
                                              )
                            WHERE similarity(
                                          immutable_unaccent(lower(trim(u.full_name))),
                                          i.normalized_keyword
                                  ) > $2
                               OR immutable_unaccent(lower(trim(u.full_name))) ILIKE '%' || i.normalized_keyword || '%'
                               OR immutable_unaccent(lower(trim(u.full_name))) = i.normalized_keyword

                            UNION ALL

                            SELECT i.keyword,
                                   TRUE    AS is_visiting_lecturer,
                                   vl.id,
                                   vl.full_name,
                                   vl.faculty_department_id,
                                   similarity(
                                           immutable_unaccent(lower(trim(vl.full_name))),
                                           i.normalized_keyword
                                   )       AS score,
                                   CASE
                                       WHEN immutable_unaccent(lower(trim(vl.full_name))) = i.normalized_keyword THEN 1
                                       ELSE 0
                                       END AS exact_score
                            FROM input i
                                     JOIN tbl_visiting_lecturers vl
                                          ON (
                                              immutable_unaccent(lower(trim(vl.full_name))) % i.normalized_keyword
                                                  OR immutable_unaccent(lower(trim(vl.full_name))) ILIKE
                                                     '%' || i.normalized_keyword || '%'
                                                  OR
                                              immutable_unaccent(lower(trim(vl.full_name))) = i.normalized_keyword
                                              )
                            WHERE similarity(
                                          immutable_unaccent(lower(trim(vl.full_name))),
                                          i.normalized_keyword
                                  ) > $2
                               OR immutable_unaccent(lower(trim(vl.full_name))) ILIKE '%' || i.normalized_keyword || '%'
                               OR immutable_unaccent(lower(trim(vl.full_name))) = i.normalized_keyword)
        SELECT DISTINCT ON (keyword, is_visiting_lecturer) keyword,
                                                           is_visiting_lecturer,
                                                           id,
                                                           full_name,
                                                           faculty_department_id,
                                                           score
        FROM candidates
        ORDER BY keyword,
                 is_visiting_lecturer,
                 exact_score DESC,
                 score DESC,
                 full_name
    `;

    const rows = await this.dataSource.query<LecturerSimilarityRow[]>(sql, [
      uniqueKeywords,
      this.lecturerSimilarityThreshold,
    ]);

    const userRepository = this.dataSource.getRepository(UserEntity);
    const visitingLecturerRepository = this.dataSource.getRepository(VisitingLecturerEntity);
    const users = new Map<string, UserEntity>();
    const visitingLecturers = new Map<string, VisitingLecturerEntity>();

    for (const row of rows) {
      if (row.is_visiting_lecturer) {
        visitingLecturers.set(
          row.keyword,
          visitingLecturerRepository.create({
            id: row.id,
            fullName: row.full_name,
            facultyDepartmentId: row.faculty_department_id,
          }),
        );
      } else {
        users.set(
          row.keyword,
          userRepository.create({
            id: row.id,
            fullName: row.full_name,
            facultyDepartmentId: row.faculty_department_id,
          }),
        );
      }
    }

    return {
      users,
      visitingLecturers,
    };
  }
}
